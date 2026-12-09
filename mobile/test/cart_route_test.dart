import 'package:counterflow_app/core/auth_redirect.dart';
import 'package:counterflow_app/features/auth/auth_state.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('the cart is a signed-in page', () {
    expect(authRedirect(AuthStatus.authenticated, '/cart'), isNull);
    expect(authRedirect(AuthStatus.unauthenticated, '/cart'), '/login');
    expect(authRedirect(AuthStatus.unknown, '/cart'), '/splash');
  });
}