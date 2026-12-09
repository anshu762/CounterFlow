import 'package:counterflow_app/core/auth_redirect.dart';
import 'package:counterflow_app/features/auth/auth_state.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('unknown sends everything except splash and status to splash', () {
    expect(authRedirect(AuthStatus.unknown, '/home'), '/splash');
    expect(authRedirect(AuthStatus.unknown, '/login'), '/splash');
    expect(authRedirect(AuthStatus.unknown, '/splash'), isNull);
    expect(authRedirect(AuthStatus.unknown, '/status'), isNull);
  });

  test('restoreFailed behaves like unknown', () {
    expect(authRedirect(AuthStatus.restoreFailed, '/home'), '/splash');
    expect(authRedirect(AuthStatus.restoreFailed, '/splash'), isNull);
    expect(authRedirect(AuthStatus.restoreFailed, '/status'), isNull);
  });

  test('unauthenticated is sent to login from protected pages', () {
    expect(authRedirect(AuthStatus.unauthenticated, '/home'), '/login');
    expect(authRedirect(AuthStatus.unauthenticated, '/splash'), '/login');
    expect(authRedirect(AuthStatus.unauthenticated, '/'), '/login');
  });

  test('unauthenticated can stay on login, signup and status', () {
    expect(authRedirect(AuthStatus.unauthenticated, '/login'), isNull);
    expect(authRedirect(AuthStatus.unauthenticated, '/signup'), isNull);
    expect(authRedirect(AuthStatus.unauthenticated, '/status'), isNull);
  });

  test('authenticated is bounced off splash, login and signup', () {
    expect(authRedirect(AuthStatus.authenticated, '/splash'), '/home');
    expect(authRedirect(AuthStatus.authenticated, '/login'), '/home');
    expect(authRedirect(AuthStatus.authenticated, '/signup'), '/home');
    expect(authRedirect(AuthStatus.authenticated, '/'), '/home');
  });

  test('authenticated can stay on home and status', () {
    expect(authRedirect(AuthStatus.authenticated, '/home'), isNull);
    expect(authRedirect(AuthStatus.authenticated, '/status'), isNull);
  });
}