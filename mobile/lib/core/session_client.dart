import 'dart:async';

import 'package:dio/dio.dart';

import 'token_store.dart';

/// HTTP client for the authenticated customer API (base: ROOT/api).
///
/// [dio] adds the bearer token and, on a 401, refreshes the session once and
/// retries the request. [bare] has no interceptor (login, signup, refresh, logout).
class SessionClient {
  SessionClient({
    required String rootUrl,
    required this.tokens,
    HttpClientAdapter? adapter,
  })  : dio = _buildDio(rootUrl),
        bare = _buildDio(rootUrl) {
    if (adapter != null) {
      dio.httpClientAdapter = adapter;
      bare.httpClientAdapter = adapter;
    }
    dio.interceptors.add(InterceptorsWrapper(onRequest: _onRequest, onError: _onError));
  }

  static const String _retriedKey = 'cf_retried';

  final TokenStore tokens;
  final Dio dio;
  final Dio bare;

  final StreamController<void> _expired = StreamController<void>.broadcast();
  Future<bool>? _inFlight;

  /// Fires when the server rejected the refresh token and the session was wiped.
  Stream<void> get sessionExpired => _expired.stream;

  static Dio _buildDio(String rootUrl) {
    final root = rootUrl.replaceAll(RegExp(r'/+$'), '');
    return Dio(
      BaseOptions(
        baseUrl: '$root/api',
        // Generous: the first request after Neon sleeps can take several seconds.
        connectTimeout: const Duration(seconds: 30),
        receiveTimeout: const Duration(seconds: 60),
        headers: {'Accept': 'application/json'},
        contentType: Headers.jsonContentType,
      ),
    );
  }

  Future<void> _onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    if (!options.headers.containsKey('Authorization')) {
      final access = await tokens.readAccess();
      if (access != null) {
        options.headers['Authorization'] = 'Bearer $access';
      }
    }
    handler.next(options);
  }

  Future<void> _onError(DioException err, ErrorInterceptorHandler handler) async {
    final req = err.requestOptions;
    final sent = req.headers['Authorization'];
    final isExpiredToken = err.response?.statusCode == 401 &&
        req.extra[_retriedKey] != true &&
        sent is String;
    if (!isExpiredToken) {
      handler.next(err);
      return;
    }

    try {
      final current = await tokens.readAccess();
      if (current == null) {
        // The session is already gone.
        handler.next(err);
        return;
      }
      // If another request already refreshed the token, just retry with the new one.
      if ('Bearer $current' == sent) {
        final refreshed = await _refreshOnce();
        if (!refreshed) {
          handler.next(err);
          return;
        }
      }
      final fresh = await tokens.readAccess();
      if (fresh == null) {
        handler.next(err);
        return;
      }
      req.extra[_retriedKey] = true;
      req.headers['Authorization'] = 'Bearer $fresh';
      final response = await dio.fetch<dynamic>(req);
      handler.resolve(response);
    } on DioException catch (e) {
      handler.next(e);
    }
  }

  /// Many requests can fail together; they all share one refresh call.
  Future<bool> _refreshOnce() {
    final running = _inFlight;
    if (running != null) return running;
    final future = _doRefresh().whenComplete(() {
      _inFlight = null;
    });
    _inFlight = future;
    return future;
  }

  Future<bool> _doRefresh() async {
    final refresh = await tokens.readRefresh();
    if (refresh == null) return false;
    try {
      final res = await bare.post<Map<String, dynamic>>(
        '/customer/auth/refresh',
        data: {'refreshToken': refresh},
      );
      final data = res.data;
      final newAccess = data?['accessToken'];
      final newRefresh = data?['refreshToken'];
      if (newAccess is! String || newRefresh is! String) {
        await _expire();
        return false;
      }
      await tokens.save(access: newAccess, refresh: newRefresh);
      return true;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      if (status == 400 || status == 401 || status == 403) {
        // The server said this session is over.
        await _expire();
        return false;
      }
      // Offline, timeout, 5xx, 429: keep the session and let the caller see the error.
      rethrow;
    }
  }

  Future<void> _expire() async {
    await tokens.clear();
    if (!_expired.isClosed) _expired.add(null);
  }

  void dispose() {
    dio.close(force: true);
    bare.close(force: true);
    _expired.close();
  }
}
