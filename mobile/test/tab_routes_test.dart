import 'package:counterflow_app/core/auth_redirect.dart';
import 'package:counterflow_app/core/widgets/app_bottom_nav.dart';
import 'package:counterflow_app/features/auth/auth_state.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('signed-in users can open every tab, invoice and order route', () {
    for (final location in [
      '/home',
      '/orders',
      '/profile',
      '/invoice/abc',
      '/home/order/abc',
      '/checkout',
      '/cart',
      '/status',
    ]) {
      expect(authRedirect(AuthStatus.authenticated, location), isNull, reason: location);
    }
  });

  test('signed-out users are sent to login from the new routes', () {
    for (final location in ['/orders', '/profile', '/invoice/abc']) {
      expect(authRedirect(AuthStatus.unauthenticated, location), '/login', reason: location);
    }
    expect(authRedirect(AuthStatus.unauthenticated, '/status'), isNull);
  });

  test('the bottom bar goes to Menu, Orders and Profile in that order', () {
    expect(AppBottomNav.paths, ['/home', '/orders', '/profile']);
  });
}