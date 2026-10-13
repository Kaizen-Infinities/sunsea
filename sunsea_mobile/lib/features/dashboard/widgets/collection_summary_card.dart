import 'package:flutter/material.dart';
import '../../../models/daily_entry_model.dart';

/// Collection Summary Card for the Dashboard home tab — renders a real
/// per-customer bar chart from the daily entries data already fetched by
/// the dashboard page (no separate API call is made here).
class CollectionSummaryCard extends StatefulWidget {
  final DailyEntriesData? dailyData;
  final VoidCallback? onTap;

  const CollectionSummaryCard({super.key, this.dailyData, this.onTap});

  @override
  State<CollectionSummaryCard> createState() => _CollectionSummaryCardState();
}

class _CollectionSummaryCardState extends State<CollectionSummaryCard> {
  int? _hoveredIndex;

  double _computeMaxValue(List<DailyEntryItem> entries) {
    double maxAmount = 0;
    for (final e in entries) {
      if (e.collectedAmount > maxAmount) maxAmount = e.collectedAmount;
    }
    if (maxAmount <= 0) return 1000;
    final target = maxAmount * 1.2;
    double step;
    if (target <= 1000) {
      step = 100;
    } else if (target <= 10000) {
      step = 1000;
    } else if (target <= 100000) {
      step = 5000;
    } else {
      step = 10000;
    }
    final rounded = (target / step).ceil() * step;
    return rounded < 1000 ? 1000 : rounded.toDouble();
  }

  String _formatAxisLabel(double value) {
    if (value >= 100000) {
      final lakhs = value / 100000;
      return '₹${lakhs == lakhs.truncateToDouble() ? lakhs.toInt().toString() : lakhs.toStringAsFixed(1)}L';
    } else if (value >= 1000) {
      final thousands = value / 1000;
      return '₹${thousands == thousands.truncateToDouble() ? thousands.toInt().toString() : thousands.toStringAsFixed(1)}k';
    }
    return '₹${value.toInt()}';
  }

  String _customerShortLabel(DailyEntryItem entry) {
    final name = (entry.customer?.displayName.isNotEmpty == true)
        ? entry.customer!.displayName
        : (entry.customer?.customerCode ?? 'Customer');
    return name.length > 10 ? name.substring(0, 10) : name;
  }

  String _customerFullLabel(DailyEntryItem entry) {
    final customer = entry.customer;
    if (customer == null) return 'Customer';
    return customer.firmName.isNotEmpty ? customer.firmName : customer.displayName;
  }

  @override
  Widget build(BuildContext context) {
    final entries = widget.dailyData?.entries ?? const <DailyEntryItem>[];
    final hasEntries = entries.isNotEmpty;
    const double barAreaHeight = 110.0;

    final maxVal = hasEntries ? _computeMaxValue(entries) : 0.0;
    final yAxisLabels = hasEntries
        ? [
            _formatAxisLabel(maxVal),
            _formatAxisLabel(maxVal * 2 / 3),
            _formatAxisLabel(maxVal * 1 / 3),
            _formatAxisLabel(0),
          ]
        : const <String>[];

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: const Color(0xFFE2E8F0),
          width: 1,
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          // Header Row
          InkWell(
            onTap: widget.onTap,
            borderRadius: BorderRadius.circular(8),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(5),
                  decoration: BoxDecoration(
                    color: const Color(0xFFEFF6FF),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.insert_chart_rounded,
                    color: Color(0xFF0284C7),
                    size: 20,
                  ),
                ),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text(
                    'Collection Summary',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF1E293B),
                      letterSpacing: -0.2,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                if (widget.onTap != null)
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: Color(0xFF94A3B8),
                    size: 20,
                  ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          if (!hasEntries)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 18),
              child: Column(
                children: const [
                  Icon(
                    Icons.bar_chart_rounded,
                    size: 28,
                    color: Color(0xFFCBD5E1),
                  ),
                  SizedBox(height: 6),
                  Text(
                    'No collections recorded for this date',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: Color(0xFF94A3B8),
                    ),
                  ),
                ],
              ),
            )
          else ...[
            // Chart Display Area
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Y-Axis Labels
                SizedBox(
                  width: 44,
                  height: barAreaHeight,
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: yAxisLabels.map((lbl) {
                      return FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: Text(
                          lbl,
                          style: const TextStyle(
                            fontSize: 10.5,
                            color: Color(0xFF94A3B8),
                            fontWeight: FontWeight.w500,
                          ),
                          maxLines: 1,
                        ),
                      );
                    }).toList(),
                  ),
                ),

                const SizedBox(width: 4),

                // Chart Grid, Bars, and X-Axis Labels
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      const double itemWidth = 56.0;
                      final double minTotalWidth = entries.length * itemWidth;
                      final bool needScroll = minTotalWidth > constraints.maxWidth;
                      final double chartContentWidth = needScroll
                          ? minTotalWidth
                          : constraints.maxWidth;

                      Widget chartBody = SizedBox(
                        width: chartContentWidth,
                        child: Column(
                          children: [
                            // Bar Chart Area with Gridlines
                            SizedBox(
                              height: barAreaHeight,
                              child: Stack(
                                children: [
                                  // Gridlines
                                  Positioned(
                                    top: 4,
                                    left: 0,
                                    right: 0,
                                    child: Container(height: 1, color: const Color(0xFFF1F5F9)),
                                  ),
                                  Positioned(
                                    top: barAreaHeight * 0.33,
                                    left: 0,
                                    right: 0,
                                    child: Container(height: 1, color: const Color(0xFFF1F5F9)),
                                  ),
                                  Positioned(
                                    top: barAreaHeight * 0.66,
                                    left: 0,
                                    right: 0,
                                    child: Container(height: 1, color: const Color(0xFFF1F5F9)),
                                  ),
                                  Positioned(
                                    bottom: 0,
                                    left: 0,
                                    right: 0,
                                    child: Container(height: 1.2, color: const Color(0xFFE2E8F0)),
                                  ),

                                  // Bars
                                  Positioned.fill(
                                    child: Row(
                                      crossAxisAlignment: CrossAxisAlignment.end,
                                      mainAxisAlignment: needScroll
                                          ? MainAxisAlignment.start
                                          : MainAxisAlignment.spaceAround,
                                      children: List.generate(entries.length, (index) {
                                        final entry = entries[index];
                                        final isSelected = _hoveredIndex == index;
                                        final barHeight = ((entry.collectedAmount / maxVal) * barAreaHeight)
                                            .clamp(6.0, barAreaHeight);
                                        const barWidth = 20.0;

                                        Widget barWidget = GestureDetector(
                                          onTap: () {
                                            setState(() {
                                              _hoveredIndex = isSelected ? null : index;
                                            });
                                          },
                                          child: SizedBox(
                                            width: needScroll ? itemWidth : 32,
                                            height: barAreaHeight,
                                            child: Align(
                                              alignment: Alignment.bottomCenter,
                                              child: AnimatedContainer(
                                                duration: const Duration(milliseconds: 250),
                                                curve: Curves.easeOutCubic,
                                                width: barWidth,
                                                height: barHeight,
                                                decoration: BoxDecoration(
                                                  gradient: LinearGradient(
                                                    begin: Alignment.topCenter,
                                                    end: Alignment.bottomCenter,
                                                    colors: isSelected
                                                        ? const [
                                                            Color(0xFF1D4ED8),
                                                            Color(0xFF1E40AF),
                                                          ]
                                                        : const [
                                                            Color(0xFF38BDF8),
                                                            Color(0xFF2563EB),
                                                          ],
                                                  ),
                                                  borderRadius: const BorderRadius.vertical(
                                                    top: Radius.circular(5),
                                                  ),
                                                  boxShadow: isSelected
                                                      ? [
                                                          BoxShadow(
                                                            color: const Color(0xFF2563EB).withValues(alpha: 0.35),
                                                            blurRadius: 6,
                                                            offset: const Offset(0, -2),
                                                          ),
                                                        ]
                                                      : null,
                                                ),
                                              ),
                                            ),
                                          ),
                                        );

                                        return needScroll
                                            ? SizedBox(width: itemWidth, child: barWidget)
                                            : Expanded(child: barWidget);
                                      }),
                                    ),
                                  ),
                                ],
                              ),
                            ),

                            const SizedBox(height: 6),

                            // X-Axis Labels row cleanly aligned with bars
                            Row(
                              mainAxisAlignment: needScroll
                                  ? MainAxisAlignment.start
                                  : MainAxisAlignment.spaceAround,
                              children: List.generate(entries.length, (index) {
                                final entry = entries[index];
                                final isSelected = _hoveredIndex == index;

                                Widget labelWidget = GestureDetector(
                                  onTap: () {
                                    setState(() {
                                      _hoveredIndex = isSelected ? null : index;
                                    });
                                  },
                                  child: Text(
                                    _customerShortLabel(entry),
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                                      color: isSelected
                                          ? const Color(0xFF1D4ED8)
                                          : const Color(0xFF64748B),
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                );

                                return needScroll
                                    ? SizedBox(
                                        width: itemWidth,
                                        child: Padding(
                                          padding: const EdgeInsets.symmetric(horizontal: 2),
                                          child: labelWidget,
                                        ),
                                      )
                                    : Expanded(
                                        child: Padding(
                                          padding: const EdgeInsets.symmetric(horizontal: 2),
                                          child: labelWidget,
                                        ),
                                      );
                              }),
                            ),
                          ],
                        ),
                      );

                      if (needScroll) {
                        return SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          physics: const BouncingScrollPhysics(),
                          child: chartBody,
                        );
                      }
                      return chartBody;
                    },
                  ),
                ),
              ],
            ),

            // Inline tooltip if a bar is tapped
            if (_hoveredIndex != null && _hoveredIndex! < entries.length) ...[
              const SizedBox(height: 8),
              Center(
                child: Container(
                  constraints: BoxConstraints(
                    maxWidth: MediaQuery.sizeOf(context).width - 64,
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: const Color(0xFF1E293B),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '${_customerFullLabel(entries[_hoveredIndex!])}: ${entries[_hoveredIndex!].formattedCollectedAmount}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                  ),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}
