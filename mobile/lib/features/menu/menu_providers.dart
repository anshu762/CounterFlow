import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_client.dart';
import '../../core/api_exception.dart';
import 'menu_models.dart';
import 'menu_repository.dart';

final menuRepositoryProvider = Provider<MenuRepository>(
  (ref) => MenuRepository(ref.watch(dioProvider)),
);

/// Always fetched fresh when Home opens, so availability is never stale.
final menuProvider = FutureProvider.autoDispose<MenuData>(
  (ref) => ref.watch(menuRepositoryProvider).fetchMenu(),
);

/// Cafe info is a nice-to-have: if it fails, Home still works.
final cafeProvider = FutureProvider.autoDispose<CafeInfo?>((ref) async {
  try {
    return await ref.watch(menuRepositoryProvider).fetchCafe();
  } on ApiException {
    return null;
  }
});