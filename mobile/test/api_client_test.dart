import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:counterflow_app/core/api_exception.dart';
import 'package:counterflow_app/core/session_client.dart';
import 'package:counterflow_app/core/token_store.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

const mePath = '/api/customer/auth/me';
const refreshPath = '/api/customer/auth/refresh';

class MemoryTokenStore implements TokenStore {
  MemoryTokenStore({this.access, this.refresh});

  String? access;
  String? refresh;

  @override
  Future<String?> readAccess() async => access;

  @override
  Future<String?> readRefresh() async => refresh;

  @override
  Future<void> save({required String access, required String refresh}) async {
    this.access = access;
    this.refresh = refresh;
  }

  @override
  Future<void> clear() async {
    access = null;
    refresh = null;
  }
}

typedef Handler = FutureOr<ResponseBody> Function(RequestOptions options);

class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);

  final Handler handler;
  final List<RequestOptions> requests = [];

  int count(String path) => requests.where((r) => r.uri.path == path).length;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody json(int status, Object body) => ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );

ResponseBody unauthorized() =>
    json(401, {'error': {'code': 'AUTH_REQUIRED', 'message': 'Sign in required'}});

SessionClient makeClient(FakeAdapter adapter, MemoryTokenStore tokens) =>
    SessionClient(rootUrl: 'http://test.local', tokens: tokens, adapter: adapter);

void main() {
  test('refreshes an expired access token and retries the request once', () async {
    final tokens = MemoryTokenStore(access: 'old', refresh: 'r1');
    final adapter = FakeAdapter((o) {
      if (o.uri.path == refreshPath) {
        return json(200, {'accessToken': 'new', 'refreshToken': 'r2'});
      }
      return o.headers['Authorization'] == 'Bearer new'
          ? json(200, {'ok': true})
          : unauthorized();
    });
    final client = makeClient(adapter, tokens);

    final res = await client.dio.get<Map<String, dynamic>>('/customer/auth/me');

    expect(res.statusCode, 200);
    expect(tokens.access, 'new');
    expect(tokens.refresh, 'r2');
    expect(adapter.count(mePath), 2);
    expect(adapter.count(refreshPath), 1);
  });

  test('three simultaneous 401s trigger exactly one refresh', () async {
    final tokens = MemoryTokenStore(access: 'old', refresh: 'r1');
    final adapter = FakeAdapter((o) async {
      if (o.uri.path == refreshPath) {
        await Future<void>.delayed(const Duration(milliseconds: 30));
        return json(200, {'accessToken': 'new', 'refreshToken': 'r2'});
      }
      return o.headers['Authorization'] == 'Bearer new'
          ? json(200, {'ok': true})
          : unauthorized();
    });
    final client = makeClient(adapter, tokens);

    final results = await Future.wait([
      client.dio.get<dynamic>('/customer/auth/me'),
      client.dio.get<dynamic>('/customer/auth/me'),
      client.dio.get<dynamic>('/customer/auth/me'),
    ]);

    expect(results.map((r) => r.statusCode), everyElement(200));
    expect(adapter.count(refreshPath), 1);
  });

  test('a rejected refresh wipes the session and announces it', () async {
    final tokens = MemoryTokenStore(access: 'old', refresh: 'r1');
    final adapter = FakeAdapter((o) {
      if (o.uri.path == refreshPath) {
        return json(401, {'error': {'code': 'REFRESH_INVALID', 'message': 'Invalid'}});
      }
      return unauthorized();
    });
    final client = makeClient(adapter, tokens);
    var expired = 0;
    client.sessionExpired.listen((_) => expired++);

    await expectLater(
      client.dio.get<dynamic>('/customer/auth/me'),
      throwsA(isA<DioException>()),
    );
    await Future<void>.delayed(Duration.zero);

    expect(tokens.access, isNull);
    expect(tokens.refresh, isNull);
    expect(expired, 1);
  });

  test('a network failure during refresh keeps the session', () async {
    final tokens = MemoryTokenStore(access: 'old', refresh: 'r1');
    final adapter = FakeAdapter((o) {
      if (o.uri.path == refreshPath) {
        throw DioException(
          requestOptions: o,
          type: DioExceptionType.connectionError,
          error: 'offline',
        );
      }
      return unauthorized();
    });
    final client = makeClient(adapter, tokens);
    var expired = 0;
    client.sessionExpired.listen((_) => expired++);

    Object? caught;
    try {
      await client.dio.get<dynamic>('/customer/auth/me');
    } on DioException catch (e) {
      caught = e;
    }
    await Future<void>.delayed(Duration.zero);

    expect(caught, isA<DioException>());
    expect(ApiException.fromDio(caught! as DioException).isNetwork, isTrue);
    expect(tokens.access, 'old');
    expect(tokens.refresh, 'r1');
    expect(expired, 0);
  });

  test('no saved tokens means no Authorization header', () async {
    final tokens = MemoryTokenStore();
    final adapter = FakeAdapter((o) => json(200, {'ok': true}));
    final client = makeClient(adapter, tokens);

    await client.dio.get<dynamic>('/customer/auth/me');

    expect(adapter.requests.single.headers.containsKey('Authorization'), isFalse);
  });
}