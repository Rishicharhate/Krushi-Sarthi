import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../app/providers.dart';
import '../../app/theme/app_colors.dart';
import '../../core/widgets/async_value_widget.dart';
import '../../shared/models/market_price.dart';

/// Mandi (APMC) prices from Agmarknet — GET /api/market/prices.
/// Defaults to the active farm's crop; the search box looks up any commodity.
class MarketPricesScreen extends ConsumerStatefulWidget {
  const MarketPricesScreen({super.key});

  @override
  ConsumerState<MarketPricesScreen> createState() => _MarketPricesScreenState();
}

class _MarketPricesScreenState extends ConsumerState<MarketPricesScreen> {
  final _controller = TextEditingController();
  bool _nearFirst = true;

  /// Nearest first (as the server sends them), or the best price first.
  List<MarketPrice> _sorted(List<MarketPrice> prices) => _nearFirst
      ? prices
      : ([...prices]..sort((a, b) => (b.modalPrice ?? 0).compareTo(a.modalPrice ?? 0)));

  @override
  void initState() {
    super.initState();
    _controller.text = ref.read(marketCommodityProvider);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final pricesAsync = ref.watch(marketPricesProvider);
    final activeFarm = ref.watch(activeFarmProvider);
    final commodity = ref.watch(marketCommodityProvider).trim();
    final showing = commodity.isNotEmpty ? commodity : (activeFarm?.crop ?? 'your crop');

    return Scaffold(
      appBar: AppBar(title: const Text('Mandi Prices')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
            child: TextField(
              controller: _controller,
              textInputAction: TextInputAction.search,
              onSubmitted: (v) => ref.read(marketCommodityProvider.notifier).state = v,
              decoration: InputDecoration(
                hintText: 'Search a commodity (e.g. Onion, Wheat)',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: commodity.isEmpty
                    ? null
                    : IconButton(
                        icon: const Icon(Icons.clear_rounded),
                        onPressed: () {
                          _controller.clear();
                          ref.read(marketCommodityProvider.notifier).state = '';
                        },
                      ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Align(
              alignment: Alignment.centerLeft,
              child: Text(
                '$showing prices around ${activeFarm?.name ?? 'your farm'}, from the last 3 days',
                style: theme.textTheme.bodySmall
                    ?.copyWith(color: theme.colorScheme.onSurfaceVariant),
              ),
            ),
          ),
          Expanded(
            child: AsyncValueWidget(
              value: pricesAsync,
              onRetry: () => ref.invalidate(marketPricesProvider),
              isEmpty: (data) => data.isEmpty,
              emptyMessage:
                  'No mandi prices reported for $showing today.\nTry another commodity, or check back tomorrow.',
              data: (prices) {
                final rows = _sorted(prices);
                return ListView.builder(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemCount: rows.length + 2,
                  itemBuilder: (context, index) {
                    if (index == 0) {
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: SegmentedButton<bool>(
                          segments: const [
                            ButtonSegment(value: true, label: Text('Nearest'), icon: Icon(Icons.near_me_rounded)),
                            ButtonSegment(value: false, label: Text('Best price'), icon: Icon(Icons.trending_up_rounded)),
                          ],
                          selected: {_nearFirst},
                          onSelectionChanged: (v) => setState(() => _nearFirst = v.first),
                        ),
                      );
                    }
                    if (index == rows.length + 1) return const _SourceNote();
                    return _PriceCard(price: rows[index - 1]);
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _PriceCard extends StatelessWidget {
  final MarketPrice price;
  const _PriceCard({required this.price});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(price.location.isEmpty ? 'Unknown market' : price.location,
                          style: theme.textTheme.titleSmall
                              ?.copyWith(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 2),
                      Text(
                        [price.state, price.arrivalDate]
                            .where((p) => p != null && p.isNotEmpty)
                            .join(' • '),
                        style: theme.textTheme.bodySmall
                            ?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        price.distanceKm == null ? 'Distance not known' : 'About ${price.distanceKm} km from your farm',
                        style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
                if (price.modalPrice != null)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppColors.primaryGreen.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      '₹${price.modalPrice!.toStringAsFixed(0)}',
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: AppColors.primaryGreen,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
              ],
            ),
            if (price.minPrice != null && price.maxPrice != null) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  _Range(label: 'Min', value: price.minPrice!),
                  const SizedBox(width: 20),
                  _Range(label: 'Max', value: price.maxPrice!),
                  const Spacer(),
                  Text('per quintal',
                      style: theme.textTheme.bodySmall
                          ?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Range extends StatelessWidget {
  final String label;
  final double value;
  const _Range({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Row(
      children: [
        Text('$label ',
            style: theme.textTheme.bodySmall
                ?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
        Text('₹${value.toStringAsFixed(0)}',
            style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
      ],
    );
  }
}

class _SourceNote extends StatelessWidget {
  const _SourceNote();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 8, 4, 24),
      child: Text(
        'Source: Agmarknet (data.gov.in). Distances are road estimates, to the market '
        'town or its district centre. Transport cost is not included. Call the market '
        'before you travel. Place data: GeoNames.',
        style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
      ),
    );
  }
}
