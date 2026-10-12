import 'package:flutter/material.dart';
import '../features/customers/models/customer_model.dart';

/// Delivery status of a route stop — mirrors the admin web app's
/// ASSIGNED -> IN_TRANSIT -> DELIVERED|CANCELLED lifecycle.
enum StopStatus { assigned, inTransit, delivered, cancelled }

/// Account tag shown on a stop, matching the admin "REMARKS" dropdown
/// (NORMAL / GOOD / VIP / WARNING).
enum StopTag { normal, good, vip, warning }

extension StopStatusX on StopStatus {
  String get label {
    switch (this) {
      case StopStatus.assigned:
        return 'Assigned';
      case StopStatus.inTransit:
        return 'In Transit';
      case StopStatus.delivered:
        return 'Delivered';
      case StopStatus.cancelled:
        return 'Cancelled';
    }
  }

  Color get bgColor {
    switch (this) {
      case StopStatus.assigned:
        return const Color(0xFFEFF6FF);
      case StopStatus.inTransit:
        return const Color(0xFFFFF7ED);
      case StopStatus.delivered:
        return const Color(0xFFF0FDF4);
      case StopStatus.cancelled:
        return const Color(0xFFFEF2F2);
    }
  }

  Color get fgColor {
    switch (this) {
      case StopStatus.assigned:
        return const Color(0xFF2563EB);
      case StopStatus.inTransit:
        return const Color(0xFFEA580C);
      case StopStatus.delivered:
        return const Color(0xFF16A34A);
      case StopStatus.cancelled:
        return const Color(0xFFDC2626);
    }
  }

  /// A stop can only move forward: Assigned -> In Transit -> Delivered/Cancelled.
  bool get isFinal => this == StopStatus.delivered || this == StopStatus.cancelled;
}

extension StopTagX on StopTag {
  String get label {
    switch (this) {
      case StopTag.normal:
        return 'Normal';
      case StopTag.good:
        return 'Good';
      case StopTag.vip:
        return 'VIP';
      case StopTag.warning:
        return 'Warning';
    }
  }

  Color get color {
    switch (this) {
      case StopTag.normal:
        return const Color(0xFF64748B);
      case StopTag.good:
        return const Color(0xFF2563EB);
      case StopTag.vip:
        return const Color(0xFF7C3AED);
      case StopTag.warning:
        return const Color(0xFFDC2626);
    }
  }
}

/// A single delivery/visit stop on a sales rep's route for a given day.
/// Shape mirrors the backend's DeliveryRouteStop (customerId, city, sequence,
/// week, day, plannedTime) returned by GET /routes/rep/:id.
class RouteStopModel {
  final String id;
  final String customerId;
  final String customerName;
  final String city;
  final int sequence;
  final String week;
  final String day;
  final String plannedTime;
  String outstanding;
  final String phone;
  final StopTag tag;
  StopStatus status;

  RouteStopModel({
    required this.id,
    required this.customerId,
    required this.customerName,
    required this.city,
    required this.sequence,
    required this.week,
    required this.day,
    required this.plannedTime,
    required this.outstanding,
    required this.phone,
    required this.tag,
    required this.status,
  });

  /// Mock week route built from the already-assigned sample customers,
  /// standing in until GET /routes/rep/:id is wired up.
  static List<RouteStopModel> get sampleWeekRoute {
    final customers = CustomerModel.sanjayAssignedCustomers;
    const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const times = ['09:30 AM', '10:15 AM', '11:00 AM', '12:30 PM', '02:00 PM', '03:30 PM'];

    final stops = <RouteStopModel>[];
    var seq = 1;
    for (var d = 0; d < days.length; d++) {
      final customer = customers[d % customers.length];
      stops.add(RouteStopModel(
        id: 'stop-${d + 1}',
        customerId: customer.id,
        customerName: customer.name,
        city: customer.location,
        sequence: seq++,
        week: '1ST WEEK',
        day: days[d],
        plannedTime: times[d],
        outstanding: customer.outstanding,
        phone: customer.phone,
        tag: StopTag.normal,
        status: StopStatus.assigned,
      ));
    }
    return stops;
  }
}
