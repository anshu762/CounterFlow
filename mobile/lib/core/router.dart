import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../features/auth/auth_controller.dart';
import '../features/auth/auth_state.dart';
import '../features/auth/login_screen.dart';
import '../features/auth/signup_screen.dart';
import '../features/cart/cart_screen.dart';
import '../features/home/home_screen.dart';
import '../features/orders/checkout_screen.dart';
import '../features/orders/invoice_screen.dart';
import '../features/orders/order_tracker_screen.dart';
import '../features/orders/orders_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/splash/splash_screen.dart';
import '../features/status/status_screen.dart';
import 'auth_redirect.dart';

final routerProvider = Provider<GoRouter>((ref) {
  // Bumped whenever the auth status changes so go_router re-runs its redirect.
  final refresh = ValueNotifier<int>(0);
  ref.listen<AuthStatus>(
    authProvider.select((s) => s.status),
    (_, _) => refresh.value++,
  );

  final router = GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) =>
        authRedirect(ref.read(authProvider).status, state.matchedLocation),
    routes: [
      GoRoute(path: '/', redirect: (_, _) => '/splash'),
      GoRoute(path: '/splash', builder: (context, state) => const SplashScreen()),
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      GoRoute(path: '/signup', builder: (context, state) => const SignupScreen()),
      GoRoute(
        path: '/home',
        builder: (context, state) => const HomeScreen(),
        routes: [
          GoRoute(
            path: 'order/:id',
            builder: (context, state) {
              final id = state.pathParameters['id'] ?? '';
              return OrderTrackerScreen(key: ValueKey(id), orderId: id);
            },
          ),
        ],
      ),
      GoRoute(path: '/orders', builder: (context, state) => const OrdersScreen()),
      GoRoute(path: '/profile', builder: (context, state) => const ProfileScreen()),
      GoRoute(
        path: '/invoice/:id',
        builder: (context, state) {
          final id = state.pathParameters['id'] ?? '';
          return InvoiceScreen(key: ValueKey(id), orderId: id);
        },
      ),
      GoRoute(path: '/checkout', builder: (context, state) => const CheckoutScreen()),
      GoRoute(path: '/cart', builder: (context, state) => const CartScreen()),
      GoRoute(path: '/status', builder: (context, state) => const StatusScreen()),
    ],
    errorBuilder: (context, state) => Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('404', style: TextStyle(fontSize: 56, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            const Text('Page not found'),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () => context.go('/home'),
              child: const Text('Back to home'),
            ),
          ],
        ),
      ),
    ),
  );

  ref.onDispose(() {
    router.dispose();
    refresh.dispose();
  });
  return router;
});