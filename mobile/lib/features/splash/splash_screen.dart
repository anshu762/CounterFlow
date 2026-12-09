import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config.dart';
import '../../core/palette.dart';
import '../../core/widgets/brand_header.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_state.dart';

class SplashScreen extends ConsumerWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authProvider);
    final failed = auth.status == AuthStatus.restoreFailed;

    return Scaffold(
      body: BrandBackdrop(
        child: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: failed
                    ? _Failure(
                        message: auth.message ?? 'Something went wrong.',
                        onRetry: () => ref.read(authProvider.notifier).restore(),
                        onStatus: () => context.push('/status'),
                      )
                    : const _Loading(),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) {
    return const Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        BrandHeader(),
        SizedBox(height: 32),
        SizedBox(
          width: 28,
          height: 28,
          child: CircularProgressIndicator(strokeWidth: 3, color: AppColors.brand),
        ),
      ],
    );
  }
}

class _Failure extends StatelessWidget {
  const _Failure({
    required this.message,
    required this.onRetry,
    required this.onStatus,
  });

  final String message;
  final VoidCallback onRetry;
  final VoidCallback onStatus;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const BrandHeader(),
        const SizedBox(height: 28),
        const Icon(Icons.cloud_off_rounded, size: 40, color: AppColors.muted),
        const SizedBox(height: 12),
        Text(
          "Can't reach the server",
          textAlign: TextAlign.center,
          style: Theme.of(context)
              .textTheme
              .titleMedium
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        Text(
          message,
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.softText),
        ),
        const SizedBox(height: 8),
        Text(
          apiBaseUrl,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 12, color: AppColors.muted),
        ),
        const SizedBox(height: 20),
        FilledButton.icon(
          onPressed: onRetry,
          icon: const Icon(Icons.refresh_rounded),
          label: const Text('Try again'),
        ),
        const SizedBox(height: 8),
        TextButton(onPressed: onStatus, child: const Text('Check server status')),
      ],
    );
  }
}