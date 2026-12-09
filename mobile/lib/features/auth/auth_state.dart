import 'auth_models.dart';

enum AuthStatus { unknown, restoreFailed, unauthenticated, authenticated }

class AuthState {
  const AuthState._(this.status, {this.customer, this.message});

  const AuthState.unknown() : this._(AuthStatus.unknown);
  const AuthState.restoreFailed(String message)
      : this._(AuthStatus.restoreFailed, message: message);
  const AuthState.unauthenticated() : this._(AuthStatus.unauthenticated);
  const AuthState.authenticated(Customer customer)
      : this._(AuthStatus.authenticated, customer: customer);

  final AuthStatus status;
  final Customer? customer;
  final String? message;
}