import '../features/auth/auth_state.dart';

/// Pure routing rule: where should a user in [status] be when they ask for [location]?
/// Returns null when the location is fine. /status (the server check page) is always allowed.
String? authRedirect(AuthStatus status, String location) {
  if (location == '/status') return null;
  return switch (status) {
    AuthStatus.unknown ||
    AuthStatus.restoreFailed =>
      location == '/splash' ? null : '/splash',
    AuthStatus.unauthenticated =>
      (location == '/login' || location == '/signup') ? null : '/login',
    AuthStatus.authenticated => const {'/', '/splash', '/login', '/signup'}.contains(location)
        ? '/home'
        : null,
  };
}