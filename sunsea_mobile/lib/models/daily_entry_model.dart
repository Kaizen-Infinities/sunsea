import 'route_stop_model.dart';

/// Sales Representative summary info in the daily route sheet.
class DailySalesRepInfo {
  final String id;
  final String repCode;
  final String fullName;
  final String empCode;

  const DailySalesRepInfo({
    required this.id,
    required this.repCode,
    required this.fullName,
    required this.empCode,
  });

  factory DailySalesRepInfo.fromJson(Map<String, dynamic> json) {
    return DailySalesRepInfo(
      id: json['id']?.toString() ?? '',
      repCode: json['repCode']?.toString() ?? '',
      fullName: json['fullName']?.toString() ?? '',
      empCode: json['empCode']?.toString() ?? '',
    );
  }
}

/// Collection & route visit summary metrics for the given date.
class DailyEntriesSummary {
  final double totalCollected;
  final double cashAndUpiAmount;
  final double chequeAmount;
  final double bankTransferAmount;
  final double repInHandAmount;
  final int totalVisits;
  final int totalReminders;

  const DailyEntriesSummary({
    this.totalCollected = 0.0,
    this.cashAndUpiAmount = 0.0,
    this.chequeAmount = 0.0,
    this.bankTransferAmount = 0.0,
    this.repInHandAmount = 0.0,
    this.totalVisits = 0,
    this.totalReminders = 0,
  });

  String get formattedTotalCollected => formatCurrency(totalCollected);
  String get formattedCashAndUpi => formatCurrency(cashAndUpiAmount);
  String get formattedCheque => formatCurrency(chequeAmount);
  String get formattedBankTransfer => formatCurrency(bankTransferAmount);
  String get formattedRepInHand => formatCurrency(repInHandAmount);

  static String formatCurrency(double amount) {
    if (amount <= 0) return '₹0';
    if (amount == amount.truncateToDouble()) {
      final whole = amount.toInt().toString().replaceAllMapped(
            RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
            (m) => '${m[1]},',
          );
      return '₹$whole';
    }
    return '₹${amount.toStringAsFixed(2)}';
  }

  factory DailyEntriesSummary.fromJson(Map<String, dynamic> json) {
    double parseNum(dynamic val) {
      if (val == null) return 0.0;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? 0.0;
    }

    int parseInt(dynamic val) {
      if (val == null) return 0;
      if (val is num) return val.toInt();
      return int.tryParse(val.toString()) ?? 0;
    }

    return DailyEntriesSummary(
      totalCollected: parseNum(json['totalCollected']),
      cashAndUpiAmount: parseNum(json['cashAndUpiAmount']),
      chequeAmount: parseNum(json['chequeAmount']),
      bankTransferAmount: parseNum(json['bankTransferAmount']),
      repInHandAmount: parseNum(json['repInHandAmount']),
      totalVisits: parseInt(json['totalVisits']),
      totalReminders: parseInt(json['totalReminders']),
    );
  }
}

/// Customer info attached to a daily entry.
class DailyEntryCustomer {
  final String id;
  final String customerCode;
  final String firmName;
  final String displayName;
  final String mobile;
  final String email;
  final String gstin;
  final String city;
  final String state;
  final String pincode;
  final String addressLine;
  final double outstandingAmount;
  final dynamic ledgerId;
  final String status;
  final String customerType;
  final String customerGrade;

  const DailyEntryCustomer({
    required this.id,
    required this.customerCode,
    required this.firmName,
    required this.displayName,
    this.mobile = '',
    this.email = '',
    this.gstin = '',
    this.city = '',
    this.state = '',
    this.pincode = '',
    this.addressLine = '',
    this.outstandingAmount = 0.0,
    this.ledgerId,
    this.status = 'Active',
    this.customerType = 'North',
    this.customerGrade = 'B Grade',
  });

  String get formattedOutstanding {
    if (outstandingAmount <= 0) return '₹0';
    if (outstandingAmount == outstandingAmount.truncateToDouble()) {
      final whole = outstandingAmount.toInt().toString().replaceAllMapped(
            RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
            (m) => '${m[1]},',
          );
      return '₹$whole';
    }
    return '₹${outstandingAmount.toStringAsFixed(2)}';
  }

  factory DailyEntryCustomer.fromJson(Map<String, dynamic> json) {
    double parseNum(dynamic val) {
      if (val == null) return 0.0;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? 0.0;
    }

    return DailyEntryCustomer(
      id: json['id']?.toString() ?? '',
      customerCode: json['customerCode']?.toString() ?? '',
      firmName: json['firmName']?.toString() ?? '',
      displayName: json['displayName']?.toString() ?? json['firmName']?.toString() ?? '',
      mobile: json['mobile']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      gstin: json['gstin']?.toString() ?? '',
      city: json['city']?.toString() ?? '',
      state: json['state']?.toString() ?? '',
      pincode: json['pincode']?.toString() ?? '',
      addressLine: json['addressLine']?.toString() ?? '',
      outstandingAmount: parseNum(json['outstandingAmount']),
      ledgerId: json['ledgerId'],
      status: json['status']?.toString() ?? 'Active',
      customerType: json['customerType']?.toString() ?? 'North',
      customerGrade: json['customerGrade']?.toString() ?? 'B Grade',
    );
  }
}

/// A single daily route visit / collection entry.
class DailyEntryItem {
  final String id;
  final String salesRepId;
  final String customerId;
  final String entryDate;
  final double collectedAmount;
  final String paymentMode;
  final String referenceNo;
  final String? chequePhotoUrl;
  final String? chequePhotoFileId;
  final String? promisedDate;
  final String remarks;
  final String status;
  final DailyEntryCustomer? customer;

  const DailyEntryItem({
    required this.id,
    required this.salesRepId,
    required this.customerId,
    required this.entryDate,
    required this.collectedAmount,
    this.paymentMode = 'CASH',
    this.referenceNo = '',
    this.chequePhotoUrl,
    this.chequePhotoFileId,
    this.promisedDate,
    this.remarks = '',
    this.status = 'COMPLETED',
    this.customer,
  });

  String get formattedCollectedAmount {
    if (collectedAmount == collectedAmount.truncateToDouble()) {
      final formatted = collectedAmount.toInt().toString().replaceAllMapped(
        RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
        (m) => '${m[1]},',
      );
      return '₹$formatted';
    }
    return '₹${collectedAmount.toStringAsFixed(2)}';
  }

  /// Extracts structured reason tag from remarks (e.g. "[Payment Delay] ...")
  String? get followUpReason {
    if (remarks.startsWith('[') && remarks.contains(']')) {
      final end = remarks.indexOf(']');
      return remarks.substring(1, end).trim();
    }
    return null;
  }

  /// Cleans remarks text by stripping structured prefix if present
  String get followUpNotes {
    if (remarks.startsWith('[') && remarks.contains(']')) {
      final end = remarks.indexOf(']');
      return remarks.substring(end + 1).trim();
    }
    return remarks;
  }

  /// Formatted promised date string (e.g. "Oct 15, 2026")
  String get formattedPromisedDate {
    if (promisedDate == null || promisedDate!.isEmpty) return '';
    try {
      final dt = DateTime.parse(promisedDate!);
      const months = [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
      ];
      return '${months[dt.month - 1]} ${dt.day}, ${dt.year}';
    } catch (_) {
      return promisedDate!;
    }
  }

  /// Parsed DateTime from promisedDate string
  DateTime? get parsedPromisedDate {
    if (promisedDate == null || promisedDate!.trim().isEmpty) return null;
    try {
      return DateTime.parse(promisedDate!.trim());
    } catch (_) {
      return null;
    }
  }

  /// Whether the promised payment date is strictly before today (overdue)
  bool get isOverdue {
    final dt = parsedPromisedDate;
    if (dt == null) return false;
    final today = DateTime.now();
    final dateOnly = DateTime(dt.year, dt.month, dt.day);
    final todayOnly = DateTime(today.year, today.month, today.day);
    return dateOnly.isBefore(todayOnly);
  }

  /// Whether the promised payment date is today
  bool get isDueToday {
    final dt = parsedPromisedDate;
    if (dt == null) return false;
    final today = DateTime.now();
    return dt.year == today.year && dt.month == today.month && dt.day == today.day;
  }

  /// Whether the promised payment date is after today
  bool get isUpcoming {
    final dt = parsedPromisedDate;
    if (dt == null) return false;
    final today = DateTime.now();
    final dateOnly = DateTime(dt.year, dt.month, dt.day);
    final todayOnly = DateTime(today.year, today.month, today.day);
    return dateOnly.isAfter(todayOnly);
  }

  /// Days overdue (0 if not overdue)
  int get daysOverdue {
    final dt = parsedPromisedDate;
    if (dt == null) return 0;
    final today = DateTime.now();
    final dateOnly = DateTime(dt.year, dt.month, dt.day);
    final todayOnly = DateTime(today.year, today.month, today.day);
    final diff = todayOnly.difference(dateOnly).inDays;
    return diff > 0 ? diff : 0;
  }

  /// Whether reminder is marked RESOLVED
  bool get isResolved => status.trim().toUpperCase() == 'RESOLVED';

  factory DailyEntryItem.fromJson(Map<String, dynamic> json) {
    double parseNum(dynamic val) {
      if (val == null) return 0.0;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? 0.0;
    }

    return DailyEntryItem(
      id: json['id']?.toString() ?? '',
      salesRepId: json['salesRepId']?.toString() ?? '',
      customerId: json['customerId']?.toString() ?? '',
      entryDate: json['entryDate']?.toString() ?? '',
      collectedAmount: parseNum(json['collectedAmount']),
      paymentMode: json['paymentMode']?.toString() ?? 'CASH',
      referenceNo: json['referenceNo']?.toString() ?? '',
      chequePhotoUrl: json['chequePhotoUrl']?.toString(),
      chequePhotoFileId: json['chequePhotoFileId']?.toString(),
      promisedDate: json['promisedDate']?.toString(),
      remarks: json['remarks']?.toString() ?? '',
      status: json['status']?.toString() ?? 'COMPLETED',
      customer: json['customer'] is Map<String, dynamic>
          ? DailyEntryCustomer.fromJson(json['customer'] as Map<String, dynamic>)
          : null,
    );
  }

  /// Converts this API daily entry into a UI RouteStopModel for the MyRoutePage view.
  RouteStopModel toRouteStopModel({
    required int sequence,
    String week = '1ST WEEK',
    String day = 'TODAY',
    String plannedTime = '10:00 AM',
  }) {
    final name = customer?.displayName.isNotEmpty == true
        ? customer!.displayName
        : customer?.firmName.isNotEmpty == true
            ? customer!.firmName
            : 'Customer #$customerId';

    final loc = customer?.city.isNotEmpty == true
        ? customer!.city
        : 'Assigned Area';

    final rawOutstanding = customer?.outstandingAmount ?? 0.0;
    final String outAmt;
    if (rawOutstanding <= 0) {
      outAmt = '₹0';
    } else if (rawOutstanding == rawOutstanding.truncateToDouble()) {
      outAmt =
          '₹${rawOutstanding.toInt().toString().replaceAllMapped(RegExp(r"(\d{1,3})(?=(\d{3})+(?!\d))"), (m) => "${m[1]},")}';
    } else {
      outAmt = '₹${rawOutstanding.toStringAsFixed(2)}';
    }

    final phone = customer?.mobile ?? '';

    // Determine stop tag based on customer grade
    StopTag tag = StopTag.normal;
    if (promisedDate != null && promisedDate!.isNotEmpty) {
      tag = StopTag.warning;
    }

    // Determine status
    StopStatus stopStatus = StopStatus.assigned;
    if (collectedAmount > 0) {
      stopStatus = StopStatus.delivered;
    } else if (promisedDate != null && promisedDate!.isNotEmpty) {
      stopStatus = StopStatus.inTransit;
    }

    return RouteStopModel(
      id: id.isNotEmpty ? id : 'stop-$sequence',
      customerId: customerId,
      customerName: name,
      city: loc,
      sequence: sequence,
      week: week,
      day: day,
      plannedTime: plannedTime,
      outstanding: outAmt,
      phone: phone,
      tag: tag,
      status: stopStatus,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      if (id.isNotEmpty) 'id': id,
      'customerId': customerId,
      'collectedAmount': collectedAmount,
      'paymentMode': paymentMode,
      'referenceNo': referenceNo,
      if (chequePhotoUrl != null && chequePhotoUrl!.isNotEmpty)
        'chequePhotoUrl': chequePhotoUrl,
      if (chequePhotoFileId != null && chequePhotoFileId!.isNotEmpty)
        'chequePhotoFileId': chequePhotoFileId,
      if (promisedDate != null) 'promisedDate': promisedDate,
      'remarks': remarks,
      'status': status,
    };
  }
}

/// The root data payload returned by GET /sales-reps/:id/daily-entries?date=YYYY-MM-DD
class DailyEntriesData {
  final DailySalesRepInfo? salesRep;
  final String date;
  final DailyEntriesSummary summary;
  final List<DailyEntryItem> entries;

  const DailyEntriesData({
    this.salesRep,
    required this.date,
    required this.summary,
    this.entries = const [],
  });

  List<DailyEntryItem> get upiEntries => entries
      .where(
        (e) =>
            e.collectedAmount > 0 &&
            e.paymentMode.trim().toUpperCase() == 'UPI',
      )
      .toList();

  double get upiAmount =>
      upiEntries.fold(0.0, (sum, e) => sum + e.collectedAmount);

  int get upiCount => upiEntries.length;

  String get formattedUpiAmount =>
      DailyEntriesSummary.formatCurrency(upiAmount);

  List<DailyEntryItem> get chequeEntries => entries
      .where(
        (e) =>
            e.collectedAmount > 0 &&
            e.paymentMode.trim().toUpperCase() == 'CHEQUE',
      )
      .toList();

  double get chequeAmount =>
      chequeEntries.fold(0.0, (sum, e) => sum + e.collectedAmount);

  int get chequeCount => chequeEntries.length;

  String get formattedChequeAmount =>
      DailyEntriesSummary.formatCurrency(chequeAmount);

  List<DailyEntryItem> get cashEntries => entries
      .where(
        (e) =>
            e.collectedAmount > 0 &&
            e.paymentMode.trim().toUpperCase() == 'CASH',
      )
      .toList();

  double get cashAmount =>
      cashEntries.fold(0.0, (sum, e) => sum + e.collectedAmount);

  int get cashCount => cashEntries.length;

  String get formattedCashAmount =>
      DailyEntriesSummary.formatCurrency(cashAmount);

  factory DailyEntriesData.fromJson(Map<String, dynamic> rawJson) {
    final json = (rawJson.containsKey('data') && rawJson['data'] is Map<String, dynamic>)
        ? rawJson['data'] as Map<String, dynamic>
        : rawJson;

    final rep = json['salesRep'] is Map<String, dynamic>
        ? DailySalesRepInfo.fromJson(json['salesRep'] as Map<String, dynamic>)
        : null;

    final summary = json['summary'] is Map<String, dynamic>
        ? DailyEntriesSummary.fromJson(json['summary'] as Map<String, dynamic>)
        : const DailyEntriesSummary();

    final entriesList = <DailyEntryItem>[];
    if (json['entries'] is List) {
      for (final e in json['entries'] as List) {
        if (e is Map<String, dynamic>) {
          entriesList.add(DailyEntryItem.fromJson(e));
        }
      }
    }

    return DailyEntriesData(
      salesRep: rep,
      date: json['date']?.toString() ?? '',
      summary: summary,
      entries: entriesList,
    );
  }

  /// Default Sanjay daily entries for 2026-10-08 matching backend live response.
  static DailyEntriesData get sampleSanjayEntries {
    return DailyEntriesData(
      salesRep: const DailySalesRepInfo(
        id: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
        repCode: 'SR-001',
        fullName: 'sanjay',
        empCode: '1002',
      ),
      date: '2026-10-08',
      summary: const DailyEntriesSummary(
        totalCollected: 1000.0,
        cashAndUpiAmount: 1000.0,
        chequeAmount: 0.0,
        bankTransferAmount: 0.0,
        repInHandAmount: 1000.0,
        totalVisits: 2,
        totalReminders: 1,
      ),
      entries: [
        const DailyEntryItem(
          id: '38103334-a243-4107-b95e-a01779dc759c',
          salesRepId: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
          customerId: '02aa70fd-f403-4d14-a646-041b095f4963',
          entryDate: '2026-10-08',
          collectedAmount: 1000.0,
          paymentMode: 'CASH',
          referenceNo: '',
          status: 'COMPLETED',
          customer: DailyEntryCustomer(
            id: '02aa70fd-f403-4d14-a646-041b095f4963',
            customerCode: 'CUST003',
            firmName: 'Dindigul 1',
            displayName: 'Dindigul 1',
            city: 'Salem',
            state: 'Tamil Nadu',
            outstandingAmount: 2650.0,
            customerType: 'North',
            customerGrade: 'B Grade',
          ),
        ),
        const DailyEntryItem(
          id: 'fc435f0e-13a9-4c64-b09d-b67bf449a775',
          salesRepId: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
          customerId: '7ca67334-ad4a-49de-825a-f6e87322140b',
          entryDate: '2026-10-08',
          collectedAmount: 0.0,
          paymentMode: 'CASH',
          referenceNo: '',
          promisedDate: '2026-10-10',
          status: 'COMPLETED',
          customer: DailyEntryCustomer(
            id: '7ca67334-ad4a-49de-825a-f6e87322140b',
            customerCode: 'CUST004',
            firmName: 'Dindigul 2',
            displayName: 'Dindigul 2',
            city: 'Dindigul',
            state: 'Tamil Nadu',
            outstandingAmount: 1000.0,
            customerType: 'North',
            customerGrade: 'B Grade',
          ),
        ),
      ],
    );
  }
}
