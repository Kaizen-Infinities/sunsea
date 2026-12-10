import 'package:flutter/material.dart';

/// Location bar displayed below the dashboard header.
/// Displays ONLY the single district allocated by Admin to the Sales Representative
/// (e.g. Madurai District), indicating active coverage route with a verified badge.
class LocationBar extends StatelessWidget {
  final String selectedLocation;
  final List<String> allocatedLocations;
  final ValueChanged<String>? onLocationChanged;

  const LocationBar({
    super.key,
    this.selectedLocation = '',
    this.allocatedLocations = const [],
    this.onLocationChanged,
  });

  String get _displayDistrict {
    final trimmed = selectedLocation.trim();
    if (trimmed.isEmpty) {
      return 'No Route Assigned';
    }
    if (trimmed.toLowerCase().contains('all')) {
      return allocatedLocations.length > 1
          ? '${allocatedLocations.join(' & ')} (All Districts)'
          : 'All Districts';
    }
    if (trimmed.toLowerCase().endsWith('district')) {
      return trimmed;
    }
    return '$trimmed District';
  }

  void _showLocationPicker(BuildContext context) {
    if (allocatedLocations.length <= 1) return;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.of(ctx).size.height * 0.75,
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Assigned Coverage Routes',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close, size: 20),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Flexible(
                  child: SingleChildScrollView(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (allocatedLocations.length > 1) ...[
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: Icon(
                              Icons.public,
                              color: selectedLocation.toLowerCase().contains('all')
                                  ? const Color(0xFF2563EB)
                                  : const Color(0xFF64748B),
                            ),
                            title: Text(
                              'All Districts (${allocatedLocations.join(' & ')})',
                              style: TextStyle(
                                fontWeight: selectedLocation.toLowerCase().contains('all')
                                    ? FontWeight.bold
                                    : FontWeight.w500,
                                color: selectedLocation.toLowerCase().contains('all')
                                    ? const Color(0xFF2563EB)
                                    : const Color(0xFF0F172A),
                              ),
                            ),
                            trailing: selectedLocation.toLowerCase().contains('all')
                                ? const Icon(Icons.check_circle, color: Color(0xFF2563EB), size: 20)
                                : null,
                            onTap: () {
                              Navigator.pop(ctx);
                              if (onLocationChanged != null) {
                                onLocationChanged!('All Districts');
                              }
                            },
                          ),
                          const Divider(height: 1),
                        ],
                        ...allocatedLocations.map((loc) {
                          final isSelected = loc.trim().toLowerCase() == selectedLocation.trim().toLowerCase();
                          return ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: Icon(
                              Icons.location_on,
                              color: isSelected ? const Color(0xFF2563EB) : const Color(0xFF64748B),
                            ),
                            title: Text(
                              '$loc District',
                              style: TextStyle(
                                fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                                color: isSelected ? const Color(0xFF2563EB) : const Color(0xFF0F172A),
                              ),
                            ),
                            trailing: isSelected
                                ? const Icon(Icons.check_circle, color: Color(0xFF2563EB), size: 20)
                                : null,
                            onTap: () {
                              Navigator.pop(ctx);
                              if (onLocationChanged != null) {
                                onLocationChanged!(loc);
                              }
                            },
                          );
                        }),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: allocatedLocations.length > 1 ? () => _showLocationPicker(context) : null,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: const Color(0xFFE2E8F0),
            width: 1,
          ),
          boxShadow: [
            BoxShadow(
              color: const Color(0xFF0F172A).withValues(alpha: 0.03),
              blurRadius: 6,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              // Map Pin Icon inside circle
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: const Color(0xFFDBEAFE),
                    width: 1,
                  ),
                ),
                child: const Icon(
                  Icons.location_on,
                  color: Color(0xFF1D4ED8),
                  size: 20,
                ),
              ),
              const SizedBox(width: 12),

              // District Title & Admin Allocation Subtitle
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Flexible(
                          child: Text(
                            _displayDistrict,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF0F172A),
                              letterSpacing: -0.2,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        if (allocatedLocations.length > 1) ...[
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.keyboard_arrow_down_rounded,
                            size: 18,
                            color: Color(0xFF64748B),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 2),
                    const Row(
                      children: [
                        Icon(
                          Icons.verified_user_outlined,
                          size: 12,
                          color: Color(0xFF64748B),
                        ),
                        SizedBox(width: 4),
                        Flexible(
                          child: Text(
                            'Allocated Route • Admin Assigned',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: Color(0xFF64748B),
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
              const SizedBox(width: 10),

              // Assigned Status Pill Badge
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 8,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: const Color(0xFFF0FDF4),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: const Color(0xFFBBF7D0),
                    width: 0.8,
                  ),
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.check_circle_rounded,
                      size: 13,
                      color: Color(0xFF16A34A),
                    ),
                    SizedBox(width: 4),
                    Text(
                      'Assigned',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF16A34A),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
