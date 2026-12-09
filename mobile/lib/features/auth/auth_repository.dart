import 'dart:async';

import 'package:dio/dio.dart';

import '../../core/api_exception.dart';
import '../../core/session_client.dart';
import 'auth_models.dart';

class AuthRepository {
  AuthRepository(this._client);

  final SessionClient _client;

  // If the backend uses different field names, change them here only.
  static const String _identifierField = 'identifier';
  static const String _refreshField = 'refreshToken';

  Future<Customer> login({required String identifier, required String password}) {
    return _guard(() async {
      final res = await _client.bare.post<Map<String, dynamic>>(
        '/customer/auth/login',
        data: {_identifierField: identifier, 'password': password},
      );
      return _startSession(res.data);
    });
  }

  Future<Customer> signup({
    required String name,
    required String phone,
    String? email,
    required String password,
  }) {
    return _guard(() async {
      final res = await _client.bare.post<Map<String, dynamic>>(
        '/customer/auth/signup',
        data: {
          'name': name,
          'phone': phone,
          if (email != null && email.isNotEmpty) 'email': email,
          'password': password,
        },
      );
      return _startSession(res.data);
    });
  }

  Future<Customer> me() {
    return _guard(() async {
      final res = await _client.dio.get<Map<String, dynamic>>('/customer/auth/me');
      final data = res.data;
      if (data == null) throw const FormatException('Empty profile response');
      final raw = data['user'] ?? data['customer'] ?? data;
      if (raw is! Map<String, dynamic>) {
        throw const FormatException('Malformed profile response');
      }
      return Customer.fromJson(raw);
    });
  }

  /// Best effort on the server, always clears the local session. Never throws.
  Future<void> logout() async {
    try {
      final refresh = await _client.tokens.readRefresh();
      final access = await _client.tokens.readAccess();
      if (refresh != null) {
        await _client.bare
            .post<dynamic>(
              '/customer/auth/logout',
              data: {_refreshField: refresh},
              options: Options(
                headers: access == null ? null : {'Authorization': 'Bearer $access'},
              ),
            )
            .timeout(const Duration(seconds: 8));
      }
    } catch (_) {
      // Offline or already expired: we still sign out locally.
    }
    await _client.tokens.clear();
  }

  Future<Customer> _startSession(Map<String, dynamic>? data) async {
    if (data == null) throw const FormatException('Empty session response');
    final session = Session.fromJson(data);
    await _client.tokens.save(
      access: session.accessToken,
      refresh: session.refreshToken,
    );
    return session.customer;
  }

  Future<T> _guard<T>(Future<T> Function() run) async {
    try {
      return await run();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    } on FormatException {
      throw const ApiException(
        message: 'The server sent an unexpected response. Please try again.',
      );
    } on TypeError {
      throw const ApiException(
        message: 'The server sent an unexpected response. Please try again.',
      );
    }
  }
}
