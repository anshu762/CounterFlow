import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../palette.dart';

/// Menu, Orders and Profile tabs. Each tab screen shows this at its bottom.
class AppBottomNav extends StatelessWidget {
  const AppBottomNav({super.key, required this.currentIndex});

  final int currentIndex;

  static const List<String> paths = ['/home', '/orders', '/profile'];

  @override
  Widget build(BuildContext context) {
    return NavigationBar(
      selectedIndex: currentIndex,
      backgroundColor: AppColors.card,
      surfaceTintColor: Colors.transparent,
      indicatorColor: AppColors.gold100,
      onDestinationSelected: (index) {
        if (index != currentIndex) context.go(paths[index]);
      },
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.restaurant_menu_outlined),
          selectedIcon: Icon(Icons.restaurant_menu_rounded, color: AppColors.brand),
          label: 'Menu',
        ),
        NavigationDestination(
          icon: Icon(Icons.receipt_long_outlined),
          selectedIcon: Icon(Icons.receipt_long_rounded, color: AppColors.brand),
          label: 'Orders',
        ),
        NavigationDestination(
          icon: Icon(Icons.person_outline_rounded),
          selectedIcon: Icon(Icons.person_rounded, color: AppColors.brand),
          label: 'Profile',
        ),
      ],
    );
  }
}
