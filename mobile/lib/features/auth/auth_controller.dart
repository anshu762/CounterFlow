import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_exception.dart';
import '../../core/config.dart';
import '../../core/session_client.dart';
import '../../core/token_store.dart';
import 'auth_repository.dart';
import 'auth_models.dart';
import 'auth_state.dart';

final tokenStoreProvider = Provider<TokenStore>((ref) => SecureTokenStore());

final sessionClientProvider = Provider<SessionClient>((ref) {
  final client = SessionClient(
    rootUrl: apiBaseUrl,
    tokens: ref.watch(tokenStoreProvider),
  );
  ref.onDispose(client.dispose);
  return client;
});

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepository(ref.watch(sessionClientProvider)),
);

final authProvider = NotifierProvider<AuthController, AuthState>(AuthController.new);

class AuthController extends Notifier<AuthState> {
  bool _restoring = false;

  @override
  AuthState build() {
    final client = ref.watch(sessionClientProvider);
    final sub = client.sessionExpired.listen((_) {
      state = const AuthState.unauthenticated();
    });
    ref.onDispose(() {
      sub.cancel();
    });
    return const AuthState.unknown();
  }

  /// Look for a saved session. Safe to call again from the "Try again" button.
  Future<void> restore() async {
    if (_restoring) return;
    _restoring = true;
    state = const AuthState.unknown();
    try {
      final hasSession = (await ref.read(tokenStoreProvider).readRefresh()) != null;
      if (!hasSession) {
        state = const AuthState.unauthenticated();
        return;
      }
      final customer = await ref.read(authRepositoryProvider).me();
      state = AuthState.authenticated(customer);
    } on ApiException catch (e) {
      if (e.status == 401 || e.status == 403) {
        await ref.read(tokenStoreProvider).clear();
        state = const AuthState.unauthenticated();
      } else {
        // Offline or server trouble: keep the saved session and let the user retry.
        state = AuthState.restoreFailed(e.message);
      }
    } finally {
      _restoring = false;
    }
  }

  /// Throws [ApiException] on failure so the screen can show the message.
  Future<void> login({required String identifier, required String password}) async {
    final customer = await ref
        .read(authRepositoryProvider)
        .login(identifier: identifier, password: password);
    state = AuthState.authenticated(customer);
  }

  /// Throws [ApiException] on failure so the screen can show the message.
  Future<void> signup({
    required String name,
    required String phone,
    String? email,
    required String password,
  }) async {
    final customer = await ref
        .read(authRepositoryProvider)
        .signup(name: name, phone: phone, email: email, password: password);
    state = AuthState.authenticated(customer);
  }

  /// Used after the profile is edited, so the greeting and profile show the new name.
  void updateCustomer(Customer customer) {
    if (state.status != AuthStatus.authenticated) return;
    state = AuthState.authenticated(customer);
  }

  Future<void> logout() async {
    await ref.read(authRepositoryProvider).logout();
    state = const AuthState.unauthenticated();
  }
}
