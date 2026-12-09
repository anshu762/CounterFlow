import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_exception.dart';
import '../../core/palette.dart';
import '../../core/widgets/app_input.dart';
import '../../core/widgets/app_bottom_nav.dart';
import '../auth/auth_controller.dart';
import '../cart/cart_bar.dart';
import '../cart/cart_providers.dart';
import '../menu/menu_filter.dart';
import '../menu/menu_item_tile.dart';
import '../menu/menu_models.dart';
import '../menu/menu_providers.dart';
import '../orders/order_providers.dart';
import 'widgets/active_order_banner.dart';
import 'widgets/home_hero.dart';
import 'widgets/home_message.dart';
import 'widgets/menu_filter_bar.dart';
import 'widgets/menu_section.dart';
import 'widgets/pinned_header.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  final _search = TextEditingController();
  String _query = '';
  bool _vegOnly = false;
  String? _categoryId;
  bool _signingOut = false;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    ref.invalidate(cafeProvider);
    ref.invalidate(menuProvider);
    ref.invalidate(activeOrderProvider);
    try {
      await ref.read(menuProvider.future);
    } catch (_) {
      // The error view below shows what went wrong.
    }
  }

  void _clearFilters() {
    _search.clear();
    setState(() {
      _query = '';
      _vegOnly = false;
      _categoryId = null;
    });
  }

  Future<void> _signOut() async {
    if (_signingOut) return;
    setState(() => _signingOut = true);
    await ref.read(authProvider.notifier).logout();
    // The router moves to Login by itself.
    if (mounted) setState(() => _signingOut = false);
  }

  void _onMenu(String value) {
    if (value == 'status') {
      context.push('/status');
    } else if (value == 'signout') {
      _signOut();
    }
  }

  List<Widget> _contentSlivers(AsyncValue<MenuData> menuAsync) {
    return menuAsync.when(
      skipLoadingOnReload: true,
      loading: () => const [MenuSkeleton()],
      error: (error, _) => [
        SliverToBoxAdapter(
          child: HomeMessage(
            icon: Icons.cloud_off_rounded,
            title: "Can't load the menu",
            body: error is ApiException
                ? error.message
                : 'Something went wrong. Please try again.',
            actionLabel: 'Try again',
            onAction: _refresh,
          ),
        ),
      ],
      data: _menuSlivers,
    );
  }

  List<Widget> _menuSlivers(MenuData menu) {
    if (menu.itemCount == 0) {
      return const [
        SliverToBoxAdapter(
          child: HomeMessage(
            icon: Icons.restaurant_menu_rounded,
            title: 'The menu is empty',
            body: 'Nothing is available right now. Please check back soon.',
          ),
        ),
      ];
    }
    final categories = menu.categories;
    final activeCategory =
        categories.any((c) => c.id == _categoryId) ? _categoryId : null;
    final groups = filterMenu(
      menu,
      query: _query,
      vegOnly: _vegOnly,
      categoryId: activeCategory,
    );
    if (groups.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: HomeMessage(
            icon: Icons.search_off_rounded,
            title: 'Nothing matches',
            body: 'Try a different search or clear the filters.',
            actionLabel: 'Clear filters',
            onAction: _clearFilters,
          ),
        ),
      ];
    }
    final slivers = <Widget>[];
    for (final group in groups) {
      if (groups.length > 1 && group.name.isNotEmpty) {
        slivers.add(SliverToBoxAdapter(child: GroupHeader(name: group.name)));
      }
      for (final category in group.categories) {
        slivers.add(SliverToBoxAdapter(child: CategoryHeader(category: category)));
        slivers.add(
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            sliver: SliverGrid(
              gridDelegate: menuGridDelegate,
              delegate: SliverChildBuilderDelegate(
                (context, index) => MenuItemTile(
                  key: ValueKey(category.items[index].id),
                  item: category.items[index],
                ),
                childCount: category.items.length,
              ),
            ),
          ),
        );
      }
    }
    return slivers;
  }

  @override
  Widget build(BuildContext context) {
    final customer = ref.watch(authProvider).customer;
    if (customer == null) return const SizedBox.shrink();
    final menuAsync = ref.watch(menuProvider);
    final menu = menuAsync.asData?.value;
    final cafe = ref.watch(cafeProvider).asData?.value;
    final cartCount = ref.watch(cartProvider.select((c) => c.itemCount));

    return Scaffold(
      body: RefreshIndicator(
        color: AppColors.brand,
        onRefresh: _refresh,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          slivers: [
            SliverAppBar(
              pinned: true,
              backgroundColor: AppColors.paper,
              foregroundColor: AppColors.ink,
              surfaceTintColor: Colors.transparent,
              title: const Text(
                'CounterFlow',
                style: TextStyle(fontFamily: displayFont, fontWeight: FontWeight.w700),
              ),
              actions: [
                IconButton(
                  tooltip: 'Cart',
                  onPressed: () => context.push('/cart'),
                  icon: Badge.count(
                    count: cartCount,
                    isLabelVisible: cartCount > 0,
                    backgroundColor: AppColors.brand,
                    textColor: Colors.white,
                    child: const Icon(Icons.shopping_bag_outlined),
                  ),
                ),
                PopupMenuButton<String>(
                  tooltip: 'Account',
                  icon: const Icon(Icons.account_circle_outlined),
                  onSelected: _onMenu,
                  itemBuilder: (context) => [
                    PopupMenuItem<String>(
                      enabled: false,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            customer.name,
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.ink,
                            ),
                          ),
                          Text(
                            customer.phone,
                            style: const TextStyle(color: AppColors.muted),
                          ),
                        ],
                      ),
                    ),
                    const PopupMenuDivider(),
                    const PopupMenuItem<String>(
                      value: 'status',
                      child: Text('Server status'),
                    ),
                    PopupMenuItem<String>(
                      value: 'signout',
                      enabled: !_signingOut,
                      child: const Text('Sign out'),
                    ),
                  ],
                ),
              ],
            ),
            SliverToBoxAdapter(child: HomeHero(name: customer.name, cafe: cafe)),
            const SliverToBoxAdapter(child: ActiveOrderBanner()),
            if (cafe != null && !cafe.acceptingOrders)
              SliverToBoxAdapter(child: ClosedBanner(name: cafe.name)),
            SliverPersistentHeader(
              pinned: true,
              delegate: PinnedHeader(
                height: 128,
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
                      child: TextField(
                        controller: _search,
                        textInputAction: TextInputAction.search,
                        onChanged: (value) => setState(() => _query = value),
                        decoration: appInputDecoration(
                          label: 'Search the menu',
                          icon: Icons.search_rounded,
                          suffix: _query.isEmpty
                              ? null
                              : IconButton(
                                  tooltip: 'Clear search',
                                  icon: const Icon(Icons.close_rounded),
                                  onPressed: () {
                                    _search.clear();
                                    setState(() => _query = '');
                                  },
                                ),
                        ),
                      ),
                    ),
                    SizedBox(
                      height: 52,
                      child: menu == null
                          ? null
                          : MenuFilterBar(
                              categories: menu.categories,
                              categoryId: _categoryId,
                              vegOnly: _vegOnly,
                              onVegChanged: (value) => setState(() => _vegOnly = value),
                              onCategoryChanged: (id) => setState(() => _categoryId = id),
                            ),
                    ),
                  ],
                ),
              ),
            ),
            ..._contentSlivers(menuAsync),
            const SliverToBoxAdapter(child: SizedBox(height: 24)),
          ],
        ),
      ),
       bottomNavigationBar: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // The nav bar below already handles the bottom inset.
          MediaQuery.removePadding(
            context: context,
            removeBottom: true,
            child: const CartBar(),
          ),
          const AppBottomNav(currentIndex: 0),
        ],
      ),
    );
  }
}