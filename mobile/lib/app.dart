import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/router.dart';
import 'core/theme.dart';
import 'features/auth/auth_controller.dart';

class CounterFlowApp extends ConsumerStatefulWidget {
  const CounterFlowApp({super.key});

  @override
  ConsumerState<CounterFlowApp> createState() => _CounterFlowAppState();
}

class _CounterFlowAppState extends ConsumerState<CounterFlowApp> {
  @override
  void initState() {
    super.initState();
    // Check for a saved session once the first frame is up.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(authProvider.notifier).restore();
    });
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'CounterFlow',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      routerConfig: router,
    );
  }
}