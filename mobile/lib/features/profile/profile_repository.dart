import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../../core/session_client.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_models.dart';
import '../auth/auth_repository.dart';

class ProfileRepository {
  ProfileRepository(this._client, this._auth);

  final SessionClient _client;
  final AuthRepository _auth;

  /// [changes] holds only name and/or email. Returns the updated customer.
  Future<Customer> updateProfile(Map<String, Object?> changes) => _guard(() async {
        final res = await _client.dio.patch<Map<String, dynamic>>(
          '/customer/auth/me',
          data: changes,
        );
        final data = res.data;
        final raw = data == null ? null : (data['user'] ?? data['customer'] ?? data);
        if (raw is Map<String, dynamic>) {
          try {
            return Customer.fromJson(raw);
          } on FormatException {
            // The reply had another shape: read the profile again below.
          }
        }
        return _auth.me();
      });

  /// If the server answers with a fresh session, it is saved so the user stays signed in.
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) =>
      _guard(() async {
        final res = await _client.dio.post<dynamic>(
          '/customer/auth/change-password',
          data: {'currentPassword': currentPassword, 'newPassword': newPassword},
        );
        final data = res.data;
        if (data is Map) {
          final access = data['accessToken'];
          final refresh = data['refreshToken'];
          if (access is String && refresh is String) {
            await _client.tokens.save(access: access, refresh: refresh);
          }
        }
      });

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

final profileRepositoryProvider = Provider<ProfileRepository>(
  (ref) => ProfileRepository(
    ref.watch(sessionClientProvider),
    ref.watch(authRepositoryProvider),
  ),
);
