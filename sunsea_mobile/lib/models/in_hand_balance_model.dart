/// Model representing a single cash handover record to cashier/accountant.
class HandoverItem {
  final int? id;
  final int? voucherId;
  final String voucherNo;
  final String date;
  final double amount;
  final String narration;

  const HandoverItem({
    this.id,
    this.voucherId,
    required this.voucherNo,
    required this.date,
    required this.amount,
    this.narration = '',
  });

  String get formattedAmount => InHandBalanceModel.formatCurrency(amount);

  factory HandoverItem.fromJson(Map<String, dynamic> json) {
    double parseNum(dynamic val) {
      if (val == null) return 0.0;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? 0.0;
    }

    return HandoverItem(
      id: (json['id'] as num?)?.toInt(),
      voucherId: (json['voucherId'] as num?)?.toInt(),
      voucherNo: json['voucherNo']?.toString() ?? 'VCH-000',
      date: json['date']?.toString() ?? '',
      amount: parseNum(json['amount']),
      narration: json['narration']?.toString() ?? '',
    );
  }
}

/// Model representing the live in-hand cash balance and collection summary for a Sales Rep.
class InHandBalanceModel {
  final String repId;
  final String repCode;
  final String fullName;
  final String empCode;
  final int ledgerId;
  final double totalCollected;
  final double totalHandedOver;
  final double inHandBalance;
  final List<HandoverItem> recentHandovers;
  final int totalVisits;
  final int pendingRemindersCount;
  final String nextReminderDate;

  const InHandBalanceModel({
    required this.repId,
    required this.repCode,
    required this.fullName,
    required this.empCode,
    this.ledgerId = 25,
    required this.totalCollected,
    required this.totalHandedOver,
    required this.inHandBalance,
    this.recentHandovers = const [],
    this.totalVisits = 2,
    this.pendingRemindersCount = 1,
    this.nextReminderDate = 'Oct 10, 2026',
  });

  String get formattedInHand => formatCurrency(inHandBalance);
  String get formattedTotalCollected => formatCurrency(totalCollected);
  String get formattedTotalHandedOver => formatCurrency(totalHandedOver);

  static String formatCurrency(double amount) {
    if (amount == amount.truncateToDouble()) {
      final whole = amount.toInt().toString().replaceAllMapped(
            RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
            (m) => '${m[1]},',
          );
      return '₹$whole.00';
    }
    return '₹${amount.toStringAsFixed(2)}';
  }

  factory InHandBalanceModel.fromApiJson(Map<String, dynamic> rawJson) {
    // Unnest "data" and "balance" if passed directly from API response wrapper
    var json = (rawJson.containsKey('data') && rawJson['data'] is Map<String, dynamic>)
        ? rawJson['data'] as Map<String, dynamic>
        : rawJson;

    if (json.containsKey('balance') && json['balance'] is Map<String, dynamic>) {
      json = json['balance'] as Map<String, dynamic>;
    }

    final rep = json['salesRep'] as Map<String, dynamic>?;

    double parseAmount(dynamic val, [double fallback = 0.0]) {
      if (val == null) return fallback;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? fallback;
    }

    final collected = parseAmount(json['totalCollected'] ?? json['totalCollectedCash'], 0.0);
    final handedOver = parseAmount(json['totalHandedOver'], 0.0);
    final inHand = parseAmount(json['inHandBalance'] ?? json['currentInHandBalance'], 0.0);

    List<HandoverItem> handovers = [];
    if (json['recentHandovers'] is List) {
      handovers = (json['recentHandovers'] as List)
          .whereType<Map<String, dynamic>>()
          .map(HandoverItem.fromJson)
          .toList();
    }

    return InHandBalanceModel(
      repId: rep?['id']?.toString() ?? json['salesRepId']?.toString() ?? '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
      repCode: rep?['repCode']?.toString() ?? 'SR-001',
      fullName: rep?['fullName']?.toString() ?? 'sanjay',
      empCode: rep?['empCode']?.toString() ?? '1002',
      ledgerId: (rep?['ledgerId'] as num?)?.toInt() ?? 25,
      totalCollected: collected,
      totalHandedOver: handedOver,
      inHandBalance: inHand,
      recentHandovers: handovers,
      totalVisits: (json['totalVisits'] as num?)?.toInt() ?? 2,
      pendingRemindersCount: (json['pendingRemindersCount'] as num?)?.toInt() ?? 1,
      nextReminderDate: json['nextReminderDate']?.toString() ?? 'Oct 10, 2026',
    );
  }

  static const InHandBalanceModel sanjayDefault = InHandBalanceModel(
    repId: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
    repCode: 'SR-001',
    fullName: 'sanjay',
    empCode: '1002',
    ledgerId: 25,
    totalCollected: 1000.0,
    totalHandedOver: 0.0,
    inHandBalance: 1000.0,
    recentHandovers: [],
    totalVisits: 2,
    pendingRemindersCount: 1,
    nextReminderDate: 'Oct 10, 2026',
  );
}
