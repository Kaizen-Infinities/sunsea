/// Model representing a single pending cheque collected from a customer,
/// not yet handed over to the office/cashier.
class PendingChequeItem {
  final String id;
  final String entryDate;
  final String customerName;
  final String customerCode;
  final double collectedAmount;
  final String? referenceNo;
  final String? chequePhotoUrl;

  const PendingChequeItem({
    required this.id,
    required this.entryDate,
    required this.customerName,
    required this.customerCode,
    required this.collectedAmount,
    this.referenceNo,
    this.chequePhotoUrl,
  });

  String get formattedAmount => InHandBalanceModel.formatCurrency(collectedAmount);

  factory PendingChequeItem.fromJson(Map<String, dynamic> json) {
    double parseNum(dynamic val) {
      if (val == null) return 0.0;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? 0.0;
    }

    return PendingChequeItem(
      id: json['id']?.toString() ?? '',
      entryDate: json['entryDate']?.toString() ?? '',
      customerName: json['customerName']?.toString() ?? '',
      customerCode: json['customerCode']?.toString() ?? '',
      collectedAmount: parseNum(json['collectedAmount']),
      referenceNo: json['referenceNo']?.toString(),
      chequePhotoUrl: json['chequePhotoUrl']?.toString(),
    );
  }
}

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
  final double cashAmount;
  final int cashCount;
  final double upiAmount;
  final int upiCount;
  final double chequeAmount;
  final int chequeCount;
  final List<PendingChequeItem> pendingCheques;

  const InHandBalanceModel({
    required this.repId,
    required this.repCode,
    required this.fullName,
    required this.empCode,
    this.ledgerId = 0,
    required this.totalCollected,
    required this.totalHandedOver,
    required this.inHandBalance,
    this.recentHandovers = const [],
    this.totalVisits = 0,
    this.pendingRemindersCount = 0,
    this.nextReminderDate = '',
    this.cashAmount = 0,
    this.cashCount = 0,
    this.upiAmount = 0,
    this.upiCount = 0,
    this.chequeAmount = 0,
    this.chequeCount = 0,
    this.pendingCheques = const [],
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

    List<PendingChequeItem> pendingCheques = [];
    if (json['pendingCheques'] is List) {
      pendingCheques = (json['pendingCheques'] as List)
          .whereType<Map<String, dynamic>>()
          .map(PendingChequeItem.fromJson)
          .toList();
    }

    return InHandBalanceModel(
      repId: rep?['id']?.toString() ?? json['salesRepId']?.toString() ?? '',
      repCode: rep?['repCode']?.toString() ?? '',
      fullName: rep?['fullName']?.toString() ?? '',
      empCode: rep?['empCode']?.toString() ?? '',
      ledgerId: (rep?['ledgerId'] as num?)?.toInt() ?? 0,
      totalCollected: collected,
      totalHandedOver: handedOver,
      inHandBalance: inHand,
      recentHandovers: handovers,
      totalVisits: (json['totalVisits'] as num?)?.toInt() ?? 0,
      pendingRemindersCount: (json['pendingRemindersCount'] as num?)?.toInt() ?? 0,
      nextReminderDate: json['nextReminderDate']?.toString() ?? '',
      cashAmount: parseAmount(json['cashAmount']),
      cashCount: (json['cashCount'] as num?)?.toInt() ?? 0,
      upiAmount: parseAmount(json['upiAmount']),
      upiCount: (json['upiCount'] as num?)?.toInt() ?? 0,
      chequeAmount: parseAmount(json['chequeAmount']),
      chequeCount: (json['chequeCount'] as num?)?.toInt() ?? 0,
      pendingCheques: pendingCheques,
    );
  }

  factory InHandBalanceModel.empty({
    String repId = '',
    String repCode = '',
    String fullName = '',
    String empCode = '',
  }) =>
      InHandBalanceModel(
        repId: repId,
        repCode: repCode,
        fullName: fullName,
        empCode: empCode,
        ledgerId: 0,
        totalCollected: 0.0,
        totalHandedOver: 0.0,
        inHandBalance: 0.0,
        recentHandovers: const [],
        totalVisits: 0,
        pendingRemindersCount: 0,
        nextReminderDate: '',
        cashAmount: 0,
        cashCount: 0,
        upiAmount: 0,
        upiCount: 0,
        chequeAmount: 0,
        chequeCount: 0,
        pendingCheques: const [],
      );
}
