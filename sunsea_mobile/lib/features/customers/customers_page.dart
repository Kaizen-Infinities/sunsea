import 'package:flutter/material.dart';
import '../../models/user_model.dart';
import 'customer_details_page.dart';
import 'models/customer_model.dart';
import 'widgets/customer_filter_sheet.dart';
import 'widgets/customer_item_card.dart';

enum CustomerTabFilter { today, pending, all }

/// Today's Customers screen matching the reference image.
/// Displays customers allocated to the sales representative strictly for their
/// assigned location (e.g. Madurai District assigned by Admin), with area filtering,
/// live search, and tab filters.
class CustomersPage extends StatefulWidget {
  final UserModel? user;
  final String assignedLocation;
  final List<String>? allocatedLocations;
  final List<CustomerModel>? customCustomers;
  final VoidCallback? onBack;
  final String title;

  const CustomersPage({
    super.key,
    this.user,
    this.assignedLocation = 'Madurai',
    this.allocatedLocations,
    this.customCustomers,
    this.onBack,
    this.title = 'Assigned Customers',
  });

  @override
  State<CustomersPage> createState() => _CustomersPageState();
}

class _CustomersPageState extends State<CustomersPage> {
  final TextEditingController _searchController = TextEditingController();
  final CustomerTabFilter _currentTab = CustomerTabFilter.all;
  String _selectedAreaFilter = 'All Areas';
  late String _selectedDistrictFilter;
  late List<CustomerModel> _allCustomers;

  @override
  void initState() {
    super.initState();
    if (widget.customCustomers != null) {
      _allCustomers = widget.customCustomers!;
    } else {
      _allCustomers = CustomerModel.sampleCustomers;
    }

    final lowerAssigned = widget.assignedLocation.trim().toLowerCase();
    if (lowerAssigned == 'all' ||
        lowerAssigned == 'all districts' ||
        lowerAssigned == 'all locations' ||
        widget.customCustomers != null) {
      _selectedDistrictFilter = 'All Districts';
    } else {
      _selectedDistrictFilter = widget.assignedLocation;
    }
  }

  @override
  void didUpdateWidget(CustomersPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.customCustomers != null && widget.customCustomers != oldWidget.customCustomers) {
      setState(() {
        _allCustomers = widget.customCustomers!;
        _selectedDistrictFilter = 'All Districts';
      });
    }
    if (widget.assignedLocation != oldWidget.assignedLocation) {
      setState(() {
        final lower = widget.assignedLocation.trim().toLowerCase();
        if (lower == 'all' || lower == 'all districts' || lower == 'all locations') {
          _selectedDistrictFilter = 'All Districts';
        } else {
          _selectedDistrictFilter = widget.assignedLocation;
        }
      });
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  /// Distinct districts / locations allocated to the sales representative
  List<String> get _distinctDistricts {
    final set = <String>{};
    if (widget.allocatedLocations != null && widget.allocatedLocations!.isNotEmpty) {
      set.addAll(widget.allocatedLocations!.map((l) => l.trim()));
    }
    for (final c in _allCustomers) {
      if (c.location.trim().isNotEmpty) {
        set.add(c.location.trim());
      }
    }
    final list = set.toList();
    list.sort();
    return list;
  }

  /// All customers allocated to this sales representative based on the selected district filter.
  List<CustomerModel> get _allocatedCustomers {
    final lower = _selectedDistrictFilter.trim().toLowerCase();
    if (lower == 'all' ||
        lower == 'all districts' ||
        lower == 'all locations') {
      return _allCustomers;
    }

    final matches = _allCustomers.where((c) {
      return c.location.trim().toLowerCase() == lower;
    }).toList();

    return matches;
  }

  /// Available areas / coverage zones within the currently selected district
  List<String> get _availableAreas {
    final set = _allocatedCustomers.map((c) => c.area).toSet();
    return set.toList()..sort();
  }

  /// Filtered customer list respecting tab, area filter, and search query
  List<CustomerModel> get _filteredCustomers {
    return _allocatedCustomers.where((c) {
      // 1. Tab filter
      if (_currentTab == CustomerTabFilter.pending &&
          c.status != CustomerStatus.pending) {
        return false;
      }

      // 2. Area filter inside assigned location
      if (_selectedAreaFilter != 'All Areas' &&
          c.area != _selectedAreaFilter) {
        return false;
      }

      // 3. Search query filter
      final query = _searchController.text.trim().toLowerCase();
      if (query.isNotEmpty) {
        final matchesName = c.name.toLowerCase().contains(query);
        final matchesLoc = c.location.toLowerCase().contains(query);
        final matchesArea = c.area.toLowerCase().contains(query);
        final matchesAmt = c.outstanding.toLowerCase().contains(query);
        if (!matchesName && !matchesLoc && !matchesArea && !matchesAmt) {
          return false;
        }
      }

      return true;
    }).toList();
  }

  void _showFilterSheet() {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return CustomerFilterSheet(
          title: 'Filter by Area',
          allLabel: 'All Areas',
          selectedLocation: _selectedAreaFilter,
          availableLocations: _availableAreas,
          onResetAll: () {
            setState(() {
              _selectedAreaFilter = 'All Areas';
            });
          },
          onLocationSelected: (area) {
            setState(() {
              _selectedAreaFilter = area;
            });
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.paddingOf(context).top;
    final customers = _filteredCustomers;
    final totalAssignedCount = _allocatedCustomers.length;

    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(
        children: [
          // Top Blue Curved Header with Back Arrow & Assigned District
          Container(
            width: double.infinity,
            padding: EdgeInsets.fromLTRB(12, topPadding + 8, 16, 18),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  Color(0xFF1347C9),
                  Color(0xFF1D5BD8),
                  Color(0xFF2563EB),
                ],
              ),
            ),
            child: Row(
              children: [
                IconButton(
                  icon: const Icon(
                    Icons.arrow_back_rounded,
                    color: Colors.white,
                    size: 24,
                  ),
                  onPressed: () {
                    if (widget.onBack != null) {
                      widget.onBack!();
                    } else if (Navigator.canPop(context)) {
                      Navigator.pop(context);
                    }
                  },
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        widget.title,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 18.5,
                          fontWeight: FontWeight.bold,
                          letterSpacing: -0.3,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          const Icon(
                            Icons.location_on,
                            size: 13,
                            color: Color(0xFFBFDBFE),
                          ),
                          const SizedBox(width: 3),
                          Flexible(
                            child: Text(
                              _selectedDistrictFilter.toLowerCase().contains('all')
                                  ? (_distinctDistricts.length > 1
                                      ? '${_distinctDistricts.join(' & ')} • All Districts (${_allCustomers.length} Shops)'
                                      : 'All Districts (${_allCustomers.length} Shops)')
                                  : (widget.user?.name.isNotEmpty == true
                                      ? '$_selectedDistrictFilter District • ${widget.user!.name}'
                                      : '$_selectedDistrictFilter District (Allocated)'),
                              style: const TextStyle(
                                color: Color(0xFFDBEAFE),
                                fontSize: 12,
                                fontWeight: FontWeight.w500,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Main Content Container
          Expanded(
            child: Column(
              children: [
                const SizedBox(height: 12),

                // Search Bar and Filter Funnel Icon Row
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Row(
                    children: [
                      // Search TextField
                      Expanded(
                        child: Container(
                          height: 42,
                          decoration: BoxDecoration(
                            color: const Color(0xFFF1F5F9),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: const Color(0xFFE2E8F0),
                              width: 0.8,
                            ),
                          ),
                          child: TextField(
                            controller: _searchController,
                            onChanged: (_) => setState(() {}),
                            style: const TextStyle(fontSize: 13.5),
                            decoration: InputDecoration(
                              hintText: 'Search customer...',
                              hintStyle: const TextStyle(
                                fontSize: 13,
                                color: Color(0xFF94A3B8),
                              ),
                              prefixIcon: const Icon(
                                Icons.search,
                                size: 20,
                                color: Color(0xFF64748B),
                              ),
                              suffixIcon: _searchController.text.isNotEmpty
                                  ? IconButton(
                                      icon: const Icon(Icons.clear, size: 16),
                                      onPressed: () {
                                        _searchController.clear();
                                        setState(() {});
                                      },
                                    )
                                  : null,
                              border: InputBorder.none,
                              contentPadding:
                                  const EdgeInsets.symmetric(vertical: 10),
                            ),
                          ),
                        ),
                      ),

                      const SizedBox(width: 10),

                      // Filter Funnel Icon Button
                      InkWell(
                        onTap: _showFilterSheet,
                        borderRadius: BorderRadius.circular(10),
                        child: Container(
                          width: 42,
                          height: 42,
                          decoration: BoxDecoration(
                            color: _selectedAreaFilter != 'All Areas'
                                ? const Color(0xFFEFF6FF)
                                : const Color(0xFFF1F5F9),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: _selectedAreaFilter != 'All Areas'
                                  ? const Color(0xFF1D4ED8)
                                  : const Color(0xFFE2E8F0),
                            ),
                          ),
                          child: Icon(
                            Icons.filter_alt_outlined,
                            size: 22,
                            color: _selectedAreaFilter != 'All Areas'
                                ? const Color(0xFF1D4ED8)
                                : const Color(0xFF475569),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                // Quick District / Location Switcher Pills (when assigned to multiple districts)
                if (_distinctDistricts.length > 1) ...[
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 34,
                    child: SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      child: Row(
                        children: List.generate(_distinctDistricts.length + 1, (index) {
                          final dist = index == 0 ? 'All Districts' : _distinctDistricts[index - 1];
                          final isSelected = dist == _selectedDistrictFilter ||
                              (index == 0 &&
                                  (_selectedDistrictFilter.toLowerCase() == 'all' ||
                                      _selectedDistrictFilter.toLowerCase() == 'all districts' ||
                                      _selectedDistrictFilter.toLowerCase() == 'all locations'));

                          final count = index == 0
                              ? _allCustomers.length
                              : _allCustomers
                                  .where((c) =>
                                      c.location.trim().toLowerCase() == dist.trim().toLowerCase())
                                  .length;

                          return Padding(
                            padding: EdgeInsets.only(right: index == _distinctDistricts.length ? 0 : 8),
                            child: GestureDetector(
                              onTap: () {
                                setState(() {
                                  _selectedDistrictFilter = dist;
                                  _selectedAreaFilter = 'All Areas';
                                });
                              },
                              child: AnimatedContainer(
                                duration: const Duration(milliseconds: 180),
                                padding: const EdgeInsets.symmetric(horizontal: 12),
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: isSelected ? const Color(0xFF1D4ED8) : const Color(0xFFF1F5F9),
                                  borderRadius: BorderRadius.circular(18),
                                  border: Border.all(
                                    color: isSelected ? const Color(0xFF1D4ED8) : const Color(0xFFE2E8F0),
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      index == 0 ? Icons.public : Icons.location_on,
                                      size: 13,
                                      color: isSelected ? Colors.white : const Color(0xFF64748B),
                                    ),
                                    const SizedBox(width: 5),
                                    Text(
                                      '$dist ($count)',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: isSelected ? FontWeight.bold : FontWeight.w600,
                                        color: isSelected ? Colors.white : const Color(0xFF334155),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        }),
                      ),
                    ),
                  ),
                ],

                // Active Area filter chip if filtered
                if (_selectedAreaFilter != 'All Areas')
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                    child: Row(
                      children: [
                        Text(
                          'Area: $_selectedAreaFilter',
                          style: const TextStyle(
                            fontSize: 12,
                            color: Color(0xFF1D4ED8),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(width: 6),
                        GestureDetector(
                          onTap: () {
                            setState(() {
                              _selectedAreaFilter = 'All Areas';
                            });
                          },
                          child: const Icon(
                            Icons.cancel,
                            size: 16,
                            color: Color(0xFF1D4ED8),
                          ),
                        ),
                      ],
                    ),
                  ),

                const SizedBox(height: 12),

                // Tab Filter: All
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                        decoration: BoxDecoration(
                          color: const Color(0xFFEFF6FF),
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(
                            color: const Color(0xFF1D4ED8),
                            width: 1.2,
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.people_alt_rounded,
                              size: 14,
                              color: Color(0xFF1D4ED8),
                            ),
                            const SizedBox(width: 6),
                            Text(
                              'All ($totalAssignedCount)',
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF1D4ED8),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 8),

                // Customers List
                Expanded(
                  child: customers.isEmpty
                      ? Center(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(
                                Icons.person_search_rounded,
                                size: 48,
                                color: Color(0xFFCBD5E1),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                _allCustomers.isEmpty
                                    ? 'No assigned customers'
                                    : 'No customers found in $_selectedDistrictFilter',
                                style: const TextStyle(
                                  color: Color(0xFF94A3B8),
                                  fontSize: 14,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        )
                      : ListView.separated(
                          physics: const BouncingScrollPhysics(),
                          padding: const EdgeInsets.only(top: 4, bottom: 20),
                          itemCount: customers.length,
                          separatorBuilder: (ctx, i) => const Divider(
                            height: 1,
                            indent: 72,
                            endIndent: 16,
                            color: Color(0xFFF1F5F9),
                          ),
                          itemBuilder: (ctx, i) {
                            final customer = customers[i];
                            return CustomerItemCard(
                              customer: customer,
                              onTap: () {
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) =>
                                        CustomerDetailsPage(customer: customer),
                                  ),
                                );
                              },
                            );
                          },
                        ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
