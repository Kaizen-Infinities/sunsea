import 'package:flutter/material.dart';
import '../../core/routes/app_routes.dart';
import '../../features/customers/models/customer_model.dart';
import '../../models/daily_entry_model.dart';
import '../../models/route_stop_model.dart';
import '../../services/customer_service.dart';
import '../../services/daily_route_service.dart';
import '../../widgets/cheque_photo_picker_section.dart';
import '../../widgets/daily_entry_summary_dialog.dart';
import '../../services/auth_service.dart';
import '../../services/dashboard_service.dart';
import '../dashboard/widgets/cash_handover_sheet.dart';

/// "My Route / Today's Visits" — a sales rep's planned stops for the week,
/// powered by GET /api/sales-reps/:id/daily-entries?date=YYYY-MM-DD
/// and POST /api/sales-reps/:id/daily-entries.
class MyRoutePage extends StatefulWidget {
  const MyRoutePage({super.key});

  @override
  State<MyRoutePage> createState() => _MyRoutePageState();
}

class _MyRoutePageState extends State<MyRoutePage> {
  final DailyRouteService _dailyRouteService = DailyRouteService();
  final CustomerService _customerService = CustomerService();
  List<RouteStopModel> _stops = [];
  late String _selectedDay;
  DailyEntriesData? _dailyData;
  bool _isLoading = false;
  DateTime _selectedDate = DateTime.now();

  static const List<String> _days = [
    'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY',
  ];

  @override
  void initState() {
    super.initState();
    _stops = [];
    final today = DateTime.now().weekday; // 1 = Monday ... 7 = Sunday
    _selectedDay = today >= 1 && today <= 6 ? _days[today - 1] : _days.first;
    _fetchDailyEntries(_selectedDate);
  }

  String _formatDateYmd(DateTime dt) {
    return '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';
  }

  Future<void> _fetchDailyEntries([DateTime? targetDate]) async {
    final dt = targetDate ?? _selectedDate;
    final dateStr = _formatDateYmd(dt);

    setState(() => _isLoading = true);

    try {
      final results = await Future.wait<dynamic>([
        _dailyRouteService.fetchDailyEntries(date: dateStr).then<DailyEntriesData?>((v) => v).catchError((e) {
          debugPrint('⚠️ [MyRoutePage] Daily entries error: $e');
          return null;
        }),
        _customerService.fetchAssignedCustomers(),
      ]);

      final data = results[0] as DailyEntriesData?;
      final assignedCustomers = results[1] as List<CustomerModel>;

      if (mounted) {
        setState(() {
          _dailyData = data;
          _selectedDate = dt;

          // 1. Group daily collection entries by customerId
          final Map<String, DailyEntryItem> entriesMap = {};
          for (final item in data?.entries ?? const <DailyEntryItem>[]) {
            final cid = item.customerId;
            if (!entriesMap.containsKey(cid)) {
              entriesMap[cid] = item;
            } else {
              final existing = entriesMap[cid]!;
              final totalAmt = existing.collectedAmount + item.collectedAmount;
              final latestPromised = (item.promisedDate != null && item.promisedDate!.isNotEmpty)
                  ? item.promisedDate
                  : existing.promisedDate;
              final latestRemarks = item.remarks.isNotEmpty ? item.remarks : existing.remarks;
              final latestStatus = (totalAmt > 0 || item.status == 'COMPLETED' || existing.status == 'COMPLETED')
                  ? 'COMPLETED'
                  : existing.status;
              entriesMap[cid] = DailyEntryItem(
                id: item.id.isNotEmpty ? item.id : existing.id,
                salesRepId: item.salesRepId,
                customerId: cid,
                entryDate: item.entryDate,
                collectedAmount: totalAmt,
                paymentMode: totalAmt > 0
                    ? (item.collectedAmount > 0 ? item.paymentMode : existing.paymentMode)
                    : existing.paymentMode,
                referenceNo: item.referenceNo.isNotEmpty ? item.referenceNo : existing.referenceNo,
                promisedDate: latestPromised,
                remarks: latestRemarks,
                status: latestStatus,
                customer: item.customer ?? existing.customer,
              );
            }
          }

          final List<RouteStopModel> unifiedStops = [];
          final Set<String> processedCustomerIds = {};

          // 2. Add all assigned customers so NO allocated customer is ever excluded!
          var seq = 1;
          for (final c in assignedCustomers) {
            processedCustomerIds.add(c.id);
            if (entriesMap.containsKey(c.id)) {
              final entry = entriesMap[c.id]!;
              final isDelivered = entry.collectedAmount > 0;
              final isFollowUp = entry.promisedDate != null && entry.promisedDate!.isNotEmpty;

              final rawInitial = double.tryParse(c.outstanding.replaceAll('₹', '').replaceAll(',', '').trim()) ?? 0.0;
              final remaining = rawInitial - entry.collectedAmount;
              final String remainingStr;
              if (entry.customer != null && entry.customer!.outstandingAmount > 0) {
                remainingStr = entry.customer!.formattedOutstanding;
              } else if (remaining <= 0) {
                remainingStr = '₹0';
              } else if (remaining == remaining.truncateToDouble()) {
                remainingStr = '₹${remaining.toInt().toString().replaceAllMapped(RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'), (m) => '${m[1]},')}';
              } else {
                remainingStr = '₹${remaining.toStringAsFixed(2)}';
              }

              unifiedStops.add(RouteStopModel(
                id: entry.id.isNotEmpty ? entry.id : 'alloc-${c.id}',
                customerId: c.id,
                customerName: c.name,
                city: c.location,
                sequence: seq++,
                week: '1ST WEEK',
                day: _selectedDay,
                plannedTime: '',
                outstanding: remainingStr,
                phone: entry.customer?.mobile.isNotEmpty == true ? entry.customer!.mobile : c.phone,
                tag: isFollowUp ? StopTag.warning : (isDelivered ? StopTag.good : StopTag.normal),
                status: isDelivered ? StopStatus.delivered : (isFollowUp ? StopStatus.inTransit : StopStatus.assigned),
              ));
            } else {
              unifiedStops.add(RouteStopModel(
                id: 'alloc-${c.id}',
                customerId: c.id,
                customerName: c.name,
                city: c.location,
                sequence: seq++,
                week: '1ST WEEK',
                day: _selectedDay,
                plannedTime: '',
                outstanding: c.outstanding,
                phone: c.phone,
                tag: StopTag.normal,
                status: StopStatus.assigned,
              ));
            }
          }

          // 3. Append any ad-hoc daily entries that are not in assignedCustomers
          for (final entry in entriesMap.values) {
            if (!processedCustomerIds.contains(entry.customerId)) {
              processedCustomerIds.add(entry.customerId);
              final isDelivered = entry.collectedAmount > 0;
              final isFollowUp = entry.promisedDate != null && entry.promisedDate!.isNotEmpty;
              unifiedStops.add(RouteStopModel(
                id: entry.id.isNotEmpty ? entry.id : 'entry-${entry.customerId}',
                customerId: entry.customerId,
                customerName: entry.customer?.displayName ?? 'Customer',
                city: entry.customer?.city ?? 'Tamil Nadu',
                sequence: seq++,
                week: '1ST WEEK',
                day: _selectedDay,
                plannedTime: '',
                outstanding: entry.customer?.formattedOutstanding ?? '₹0',
                phone: entry.customer?.mobile ?? '',
                tag: isFollowUp ? StopTag.warning : (isDelivered ? StopTag.good : StopTag.normal),
                status: isDelivered ? StopStatus.delivered : (isFollowUp ? StopStatus.inTransit : StopStatus.assigned),
              ));
            }
          }

          _stops = [
            ..._stops.where((s) => s.day != _selectedDay),
            ...unifiedStops,
          ];
        });
      }
    } catch (e) {
      debugPrint('⚠️ [MyRoutePage] Error loading daily entries: $e');
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(2025, 1, 1),
      lastDate: DateTime(2030, 12, 31),
    );
    if (picked != null) {
      _fetchDailyEntries(picked);
    }
  }

  /// Submits the batch of daily route sheet entries for the selected date to the backend.
  Future<void> _submitCurrentDaySheet() async {
    if (_dailyRouteService.isSaving) return;

    if (_dailyData == null || _dailyData!.entries.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: Color(0xFF1E293B),
          content: Text('No route entries available to submit for this date.'),
        ),
      );
      return;
    }

    setState(() => _isLoading = true);

    try {
      final dateStr = _formatDateYmd(_selectedDate);
      final entriesPayload = _dailyData!.entries.map((e) => e.toJson()).toList();

      final result = await _dailyRouteService.saveDailyEntries(
        date: dateStr,
        entries: entriesPayload,
      );

      if (mounted) {
        setState(() {
          _dailyData = result;
        });

        await DailyEntrySummaryDialog.show(
          context,
          title: 'Daily Route Sheet Submitted',
          subtitle: 'All ${result.entries.length} visits & collections recorded in accounting ledger.',
          data: result,
        );
      }
    } catch (e) {
      if (mounted) {
        final err = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFFDC2626),
            content: Row(
              children: [
                const Icon(Icons.error_outline_rounded, color: Colors.white, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text(err)),
              ],
            ),
            duration: const Duration(seconds: 4),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Future<void> _openTransferCash() async {
    final repId = _dailyData?.salesRep?.id ??
        AuthService.currentLoggedInUser?.salesRepId;
    try {
      final inHand = await DashboardService().fetchInHandBalance(repId: repId);
      if (!mounted) return;
      CashHandoverSheet.show(
        context,
        inHandBalance: inHand,
        onSuccess: (updated) {
          _fetchDailyEntries();
        },
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFFDC2626),
          content: Text(
            e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', ''),
          ),
        ),
      );
    }
  }

  List<RouteStopModel> get _stopsForSelectedDay =>
      _stops.where((s) => s.day == _selectedDay).toList()
        ..sort((a, b) => a.sequence.compareTo(b.sequence));


  void _showStopActionSheet(RouteStopModel stop) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        final screenHeight = MediaQuery.sizeOf(ctx).height;
        return Container(
          constraints: BoxConstraints(maxHeight: screenHeight * 0.85),
          child: Material(
            color: Colors.white,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
            child: SafeArea(
              top: false,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Center(
                      child: Container(
                        width: 36,
                        height: 4,
                        decoration: BoxDecoration(
                          color: const Color(0xFFCBD5E1),
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      stop.customerName,
                      style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 2),
                    Text('${stop.city} • Outstanding: ${stop.outstanding}', style: const TextStyle(fontSize: 13, color: Color(0xFF64748B))),
                    const Divider(height: 24),
                    ListTile(
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(color: Color(0xFFDCFCE7), shape: BoxShape.circle),
                        child: const Icon(Icons.payments_rounded, color: Color(0xFF16A34A), size: 20),
                      ),
                      title: const Text('Collect Payment', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14.5)),
                      subtitle: const Text('Record Cash, UPI, or Cheque collection', style: TextStyle(fontSize: 12)),
                      trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: () {
                        Navigator.pop(ctx);
                        _showCollectPaymentSheet(stop);
                      },
                    ),
                    ListTile(
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(color: Color(0xFFFEF3C7), shape: BoxShape.circle),
                        child: const Icon(Icons.event_note_rounded, color: Color(0xFFD97706), size: 20),
                      ),
                      title: const Text('Record Follow-up / Not Paid', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14.5)),
                      subtitle: const Text('Set customer promised payment date', style: TextStyle(fontSize: 12)),
                      trailing: const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: () {
                        Navigator.pop(ctx);
                        _showFollowUpSheet(stop);
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  void _showCollectPaymentSheet(RouteStopModel stop) {
    final rawAmt = double.tryParse(
            stop.outstanding.replaceAll('₹', '').replaceAll(',', '').trim()) ??
        0.0;
    final cleanAmount = rawAmt > 0
        ? (rawAmt == rawAmt.truncateToDouble()
            ? rawAmt.toInt().toString()
            : rawAmt.toStringAsFixed(2))
        : '';
    final amountController = TextEditingController(text: cleanAmount);
    String selectedMode = 'Cash';
    final refController = TextEditingController();
    final remarksController = TextEditingController();
    String? chequePhotoUrl;
    String? chequePhotoFileId;
    bool isUploadingPhoto = false;
    bool isSubmitting = false;
    String? submitError;

    String formatCurrency(double val) {
      if (val <= 0) return '₹0';
      if (val == val.truncateToDouble()) {
        final whole = val.toInt().toString().replaceAllMapped(
              RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
              (m) => '${m[1]},',
            );
        return '₹$whole';
      }
      return '₹${val.toStringAsFixed(2)}';
    }

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        final screenHeight = MediaQuery.sizeOf(ctx).height;
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final bottomInset = MediaQuery.viewInsetsOf(ctx).bottom;
            final enteredText = amountController.text.replaceAll(',', '').trim();
            final enteredAmt = double.tryParse(enteredText) ?? 0.0;
            final remainingBalance = (rawAmt - enteredAmt).clamp(0.0, double.infinity);
            final isPartial = enteredAmt > 0 && enteredAmt < rawAmt;
            final isFull = enteredAmt >= rawAmt && rawAmt > 0;

            return Container(
              constraints: BoxConstraints(
                maxHeight: screenHeight * 0.9,
              ),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: EdgeInsets.only(bottom: bottomInset),
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Center(
                          child: Container(
                            width: 36,
                            height: 4,
                            decoration: BoxDecoration(
                              color: const Color(0xFFCBD5E1),
                              borderRadius: BorderRadius.circular(2),
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Collect Payment',
                                    style: TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF0F172A),
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    stop.customerName,
                                    style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.close, size: 20),
                              onPressed: isSubmitting ? null : () => Navigator.pop(ctx),
                            ),
                          ],
                        ),
                        if (submitError != null) ...[
                          const SizedBox(height: 10),
                          Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFEE2E2),
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(color: const Color(0xFFFCA5A5)),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.error_outline_rounded, color: Color(0xFFDC2626), size: 18),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    submitError!,
                                    style: const TextStyle(fontSize: 12.5, color: Color(0xFF991B1B)),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                        const Divider(height: 20),

                        // Outstanding & Live Balance Breakdown Card
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: Column(
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Current Outstanding:', style: TextStyle(fontSize: 13, color: Color(0xFF64748B)))),
                                  const SizedBox(width: 8),
                                  Text(
                                    stop.outstanding,
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Paying Now:', style: TextStyle(fontSize: 13, color: Color(0xFF64748B)))),
                                  const SizedBox(width: 8),
                                  Text(
                                    formatCurrency(enteredAmt),
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF16A34A)),
                                  ),
                                ],
                              ),
                              const Divider(height: 16),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(child: Text('Remaining Outstanding:', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Color(0xFF0F172A)))),
                                  const SizedBox(width: 8),
                                  Text(
                                    formatCurrency(remainingBalance),
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.bold,
                                      color: isFull ? const Color(0xFF16A34A) : (isPartial ? const Color(0xFFD97706) : const Color(0xFF1D4ED8)),
                                    ),
                                  ),
                                ],
                              ),
                              if (isPartial) ...[
                                const SizedBox(height: 10),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFFEF3C7),
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: const Color(0xFFFDE68A)),
                                  ),
                                  child: Row(
                                    children: [
                                      const Icon(Icons.info_outline_rounded, size: 16, color: Color(0xFFD97706)),
                                      const SizedBox(width: 6),
                                      Expanded(
                                        child: Text(
                                          'Partial Payment: Balance of ${formatCurrency(remainingBalance)} will remain.',
                                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFB45309)),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ] else if (isFull) ...[
                                const SizedBox(height: 10),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFDCFCE7),
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: const Color(0xFFBBF7D0)),
                                  ),
                                  child: const Row(
                                    children: [
                                      Icon(Icons.check_circle_outline_rounded, size: 16, color: Color(0xFF16A34A)),
                                      SizedBox(width: 6),
                                      Expanded(
                                        child: Text(
                                          'Full Settlement: Outstanding balance will be cleared to ₹0.',
                                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF15803D)),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),

                        const Text('Collection Amount (₹) *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        TextField(
                          controller: amountController,
                          enabled: !isSubmitting,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                          onChanged: (_) => setModalState(() {}),
                          decoration: InputDecoration(
                            prefixIcon: const Icon(Icons.currency_rupee, size: 20, color: Color(0xFF1D4ED8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          ),
                        ),
                        const SizedBox(height: 14),

                        const Text('Payment Mode *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: selectedMode,
                          items: const [
                            DropdownMenuItem(value: 'Cash', child: Text('Cash')),
                            DropdownMenuItem(value: 'UPI (GPay / PhonePe)', child: Text('UPI (GPay / PhonePe)')),
                            DropdownMenuItem(value: 'Cheque', child: Text('Cheque')),
                            DropdownMenuItem(value: 'Bank Transfer (NEFT/RTGS)', child: Text('Bank Transfer (NEFT/RTGS)')),
                          ],
                          onChanged: (isSubmitting || isUploadingPhoto)
                              ? null
                              : (v) => setModalState(() {
                                    selectedMode = v ?? 'Cash';
                                    submitError = null;
                                  }),
                          decoration: InputDecoration(
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          ),
                        ),
                        const SizedBox(height: 14),

                        Text(
                          selectedMode == 'Cheque'
                              ? 'Cheque Reference No. *'
                              : 'Reference No. (Optional)',
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B)),
                        ),
                        const SizedBox(height: 6),
                        TextField(
                          controller: refController,
                          enabled: !isSubmitting,
                          decoration: InputDecoration(
                            hintText: selectedMode == 'Cheque'
                                ? 'Enter Cheque No. (e.g. CHQ-482910)'
                                : 'e.g. RCP-0910-01 or UTR No.',
                            hintStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF94A3B8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          ),
                        ),
                        const SizedBox(height: 14),
                        if (selectedMode == 'Cheque') ...[
                          ChequePhotoPickerSection(
                            dailyRouteService: _dailyRouteService,
                            repId: _dailyData?.salesRep?.id,
                            enabled: !isSubmitting,
                            uploadedUrl: chequePhotoUrl,
                            onPhotoChanged: (res) => setModalState(() {
                              chequePhotoUrl = res?.url;
                              chequePhotoFileId = res?.fileId;
                            }),
                            onUploadingChanged: (val) => setModalState(() {
                              isUploadingPhoto = val;
                            }),
                            onErrorChanged: (err) => setModalState(() {
                              submitError = err;
                            }),
                          ),
                          const SizedBox(height: 14),
                        ],

                        const Text('Collection Remarks (Optional)', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        TextField(
                          controller: remarksController,
                          enabled: !isSubmitting,
                          decoration: InputDecoration(
                            hintText: 'e.g. Collected cash against outstanding invoice',
                            hintStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF94A3B8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          ),
                        ),
                        const SizedBox(height: 20),

                        SizedBox(
                          width: double.infinity,
                          height: 48,
                          child: ElevatedButton(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF1D4ED8),
                              disabledBackgroundColor: const Color(0xFF93C5FD),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            onPressed: (isSubmitting || isUploadingPhoto)
                                ? null
                                : () async {
                                    final amount = double.tryParse(amountController.text.replaceAll(',', '').trim());
                                    if (amount == null || amount <= 0) {
                                      setModalState(() => submitError = 'Please enter a valid collection amount.');
                                      return;
                                    }
                                    final custId = stop.customerId;
                                    if (custId.isEmpty) {
                                      setModalState(() => submitError = 'Customer ID is missing for this stop.');
                                      return;
                                    }
                                    final isCheque = selectedMode == 'Cheque';
                                    final refTrimmed = refController.text.trim();
                                    if (isCheque) {
                                      if (refTrimmed.isEmpty) {
                                        setModalState(() => submitError = 'Please enter the cheque reference number.');
                                        return;
                                      }
                                      if (chequePhotoUrl == null || chequePhotoUrl!.isEmpty) {
                                        setModalState(() => submitError = 'Please upload a photo of the customer cheque.');
                                        return;
                                      }
                                    }

                                    setModalState(() {
                                      isSubmitting = true;
                                      submitError = null;
                                    });

                                    try {
                                      final dateStr = _formatDateYmd(_selectedDate);
                                      final existingEntry = _dailyData?.entries
                                          .cast<DailyEntryItem?>()
                                          .firstWhere(
                                            (e) => e?.customerId == custId,
                                            orElse: () => null,
                                          );

                                      final combinedRemarks = remarksController.text.trim();

                                      final responseData = await _dailyRouteService.saveSingleCustomerEntry(
                                        entryId: existingEntry?.id,
                                        date: dateStr,
                                        customerId: custId,
                                        collectedAmount: amount,
                                        paymentMode: selectedMode,
                                        referenceNo: refTrimmed,
                                        chequePhotoUrl: isCheque ? chequePhotoUrl : null,
                                        chequePhotoFileId: isCheque ? chequePhotoFileId : null,
                                        promisedDate: null,
                                        remarks: combinedRemarks,
                                        status: isCheque ? 'CHEQUE_PENDING' : 'COMPLETED',
                                      );

                                      if (ctx.mounted) Navigator.pop(ctx);
                                      if (mounted) {
                                        // Use backend-returned outstanding (authoritative after decrement)
                                        final updatedEntry = responseData.entries
                                            .cast<DailyEntryItem?>()
                                            .firstWhere((e) => e?.customerId == custId, orElse: () => null);
                                        final newOutstandingFormatted = updatedEntry?.customer?.formattedOutstanding
                                            ?? formatCurrency(remainingBalance);
                                        final newOutstanding = updatedEntry?.customer?.outstandingAmount
                                            ?? remainingBalance;

                                        setState(() {
                                          stop.outstanding = newOutstandingFormatted;
                                          if (newOutstanding <= 0) {
                                            stop.status = StopStatus.delivered;
                                          } else {
                                            stop.status = StopStatus.inTransit;
                                          }
                                          _dailyData = responseData;
                                        });

                                        await DailyEntrySummaryDialog.show(
                                          context,
                                          title: 'Collection Saved & Voucher Created',
                                          subtitle: '${formatCurrency(amount)} received from ${stop.customerName}.\nUpdated outstanding: $newOutstandingFormatted',
                                          extraNote: null,
                                          data: responseData,
                                        );
                                        if (!mounted) return;
                                        Navigator.popUntil(context, (route) => route.isFirst);
                                      }
                                    } catch (e) {
                                      if (ctx.mounted) {
                                        setModalState(() {
                                          isSubmitting = false;
                                          submitError = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
                                        });
                                      }
                                    }
                                  },
                            child: isSubmitting
                                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                                : Text(
                                    'Confirm & Save Collection',
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                                  ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }

  void _showFollowUpSheet(RouteStopModel stop) {
    DateTime promisedDate = DateTime.now().add(const Duration(days: 3));
    String selectedReason = 'Payment Delay';
    final List<String> reasons = const [
      'Payment Delay',
      'Shop Closed',
      'Owner Not Available',
      'Cash Crunch / Insufficient Funds',
      'Disputed Invoice / Goods Issue',
      'Cheque Under Processing',
      'Other Reason',
    ];
    final remarksController = TextEditingController(text: 'Customer requested follow-up.');
    bool isSubmitting = false;
    String? submitError;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        final screenHeight = MediaQuery.sizeOf(ctx).height;
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final bottomInset = MediaQuery.viewInsetsOf(ctx).bottom;
            final formattedPromised =
                '${promisedDate.year}-${promisedDate.month.toString().padLeft(2, '0')}-${promisedDate.day.toString().padLeft(2, '0')}';

            return Container(
              constraints: BoxConstraints(
                maxHeight: screenHeight * 0.9,
              ),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: EdgeInsets.only(bottom: bottomInset),
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Center(
                          child: Container(
                            width: 36,
                            height: 4,
                            decoration: BoxDecoration(
                              color: const Color(0xFFCBD5E1),
                              borderRadius: BorderRadius.circular(2),
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Record Follow-up / Not Paid',
                                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(stop.customerName, style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)), overflow: TextOverflow.ellipsis),
                                ],
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.close, size: 20),
                              onPressed: isSubmitting ? null : () => Navigator.pop(ctx),
                            ),
                          ],
                        ),
                        if (submitError != null) ...[
                          const SizedBox(height: 10),
                          Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFEE2E2),
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(color: const Color(0xFFFCA5A5)),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.error_outline_rounded, color: Color(0xFFDC2626), size: 18),
                                const SizedBox(width: 8),
                                Expanded(child: Text(submitError!, style: const TextStyle(fontSize: 12.5, color: Color(0xFF991B1B)))),
                              ],
                            ),
                          ),
                        ],
                        const Divider(height: 20),

                        // Outstanding Balance Reference Card (Rule 4: Recording follow-up does not reduce balance)
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: const Color(0xFFDBEAFE)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Expanded(
                                    child: Text(
                                      'Outstanding Balance Reference:',
                                      style: TextStyle(fontSize: 12.5, color: Color(0xFF1E40AF)),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Flexible(
                                    child: Text(
                                      stop.outstanding,
                                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF1D4ED8)),
                                      textAlign: TextAlign.right,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              const Row(
                                children: [
                                  Icon(Icons.lock_clock_rounded, size: 14, color: Color(0xFF2563EB)),
                                  SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      'Recording a promised payment date will not reduce the outstanding balance.',
                                      style: TextStyle(fontSize: 11.5, color: Color(0xFF1E40AF)),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),

                        const Text('Promised Payment Date *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        InkWell(
                          onTap: isSubmitting
                              ? null
                              : () async {
                                  final picked = await showDatePicker(
                                    context: ctx,
                                    initialDate: promisedDate,
                                    firstDate: DateTime.now(),
                                    lastDate: DateTime.now().add(const Duration(days: 365)),
                                  );
                                  if (picked != null) {
                                    setModalState(() => promisedDate = picked);
                                  }
                                },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.calendar_today_rounded, size: 18, color: Color(0xFF1D4ED8)),
                                const SizedBox(width: 10),
                                Text(formattedPromised, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                                const Spacer(),
                                const Text('Change', style: TextStyle(fontSize: 12.5, color: Color(0xFF1D4ED8), fontWeight: FontWeight.bold)),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        const Text('Follow-up Reason *', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: DropdownButtonHideUnderline(
                            child: DropdownButton<String>(
                              value: selectedReason,
                              isExpanded: true,
                              icon: const Icon(Icons.keyboard_arrow_down_rounded, color: Color(0xFF64748B)),
                              items: reasons.map((r) {
                                return DropdownMenuItem<String>(
                                  value: r,
                                  child: Text(r, style: const TextStyle(fontSize: 13.5, color: Color(0xFF0F172A))),
                                );
                              }).toList(),
                              onChanged: isSubmitting
                                  ? null
                                  : (val) {
                                      if (val != null) {
                                        setModalState(() => selectedReason = val);
                                      }
                                    },
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        const Text('Follow-up Notes / Commitment', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1E293B))),
                        const SizedBox(height: 6),
                        TextField(
                          controller: remarksController,
                          enabled: !isSubmitting,
                          decoration: InputDecoration(
                            hintText: 'e.g. Shop visited. Owner committed to pay on promised date.',
                            hintStyle: const TextStyle(fontSize: 12.5, color: Color(0xFF94A3B8)),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          ),
                        ),
                        const SizedBox(height: 20),
                        SizedBox(
                          width: double.infinity,
                          height: 48,
                          child: ElevatedButton(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFFD97706),
                              disabledBackgroundColor: const Color(0xFFFDE68A),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            ),
                            onPressed: isSubmitting
                                ? null
                                : () async {
                                    final custId = stop.customerId;
                                    if (custId.isEmpty) {
                                      setModalState(() => submitError = 'Customer ID is missing for this stop.');
                                      return;
                                    }

                                    setModalState(() {
                                      isSubmitting = true;
                                      submitError = null;
                                    });

                                    try {
                                      final dateStr = _formatDateYmd(_selectedDate);
                                      final combinedRemarks = remarksController.text.trim().isNotEmpty
                                          ? '[$selectedReason] ${remarksController.text.trim()}'
                                          : '[$selectedReason]';

                                      final existingEntry = _dailyData?.entries
                                          .cast<DailyEntryItem?>()
                                          .firstWhere(
                                            (e) => e?.customerId == custId,
                                            orElse: () => null,
                                          );

                                      final responseData = await _dailyRouteService.saveSingleCustomerEntry(
                                        entryId: existingEntry?.id,
                                        date: dateStr,
                                        customerId: custId,
                                        collectedAmount: 0.0,
                                        paymentMode: 'FOLLOWUP_ONLY',
                                        promisedDate: formattedPromised,
                                        remarks: combinedRemarks,
                                        status: 'COMPLETED',
                                      );

                                      if (ctx.mounted) Navigator.pop(ctx);
                                      if (mounted) {
                                        setState(() {
                                          stop.status = StopStatus.inTransit;
                                          _dailyData = responseData;
                                        });
                                        await DailyEntrySummaryDialog.show(
                                          context,
                                          title: 'Follow-up Reminder Saved',
                                          subtitle: 'Promised payment date registered for ${stop.customerName} on $formattedPromised.\nOutstanding balance remains ${stop.outstanding}.',
                                          extraNote: 'Added to Reminders list for follow-up.',
                                          data: responseData,
                                        );
                                        await _fetchDailyEntries(_selectedDate);
                                      }
                                    } catch (e) {
                                      if (ctx.mounted) {
                                        setModalState(() {
                                          isSubmitting = false;
                                          submitError = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
                                        });
                                      }
                                    }
                                  },
                            child: isSubmitting
                                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                                : const Text('Confirm & Save Follow-up', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white)),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }


  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.paddingOf(context).top;
    final stopsToday = _stopsForSelectedDay;
    final completedCount = stopsToday.where((s) => s.status == StopStatus.delivered).length;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: EdgeInsets.fromLTRB(8, topPadding + 6, 16, 16),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF1347C9), Color(0xFF1D5BD8), Color(0xFF2563EB)],
              ),
            ),
            child: Row(
              children: [
                IconButton(
                  icon: const Icon(Icons.arrow_back_rounded, color: Colors.white, size: 24),
                  onPressed: () => Navigator.pop(context),
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'My Route',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 19,
                          fontWeight: FontWeight.bold,
                          letterSpacing: -0.3,
                        ),
                      ),
                      Text(
                        _dailyData != null
                            ? '${_dailyData!.date} • $completedCount of ${stopsToday.length} completed'
                            : '$completedCount of ${stopsToday.length} visits completed',
                        style: const TextStyle(color: Colors.white70, fontSize: 12.5),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.calendar_month_rounded, color: Colors.white, size: 22),
                  tooltip: 'Select Route Date',
                  onPressed: _pickDate,
                ),
                IconButton(
                  icon: const Icon(Icons.receipt_long_rounded, color: Colors.white, size: 22),
                  tooltip: 'Collection Sheet',
                  onPressed: () => Navigator.pushNamed(context, AppRoutes.collectionSheet),
                ),
                IconButton(
                  icon: const Icon(Icons.currency_exchange_rounded, color: Colors.white, size: 21),
                  tooltip: 'Transfer Cash / Expenses',
                  onPressed: _openTransferCash,
                ),
                IconButton(
                  icon: const Icon(Icons.cloud_upload_rounded, color: Colors.white, size: 22),
                  tooltip: 'Submit Day Sheet',
                  onPressed: _submitCurrentDaySheet,
                ),
              ],
            ),
          ),

          // Day selector
          Container(
            color: Colors.white,
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: SizedBox(
              height: 36,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 14),
                itemCount: _days.length,
                separatorBuilder: (context, index) => const SizedBox(width: 8),
                itemBuilder: (context, index) {
                  final day = _days[index];
                  final isSelected = day == _selectedDay;
                  final shortLabel = day.substring(0, 3);
                  return GestureDetector(
                    onTap: () => setState(() => _selectedDay = day),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: isSelected ? const Color(0xFF1D4ED8) : const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: Text(
                        shortLabel[0] + shortLabel.substring(1).toLowerCase(),
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: isSelected ? Colors.white : const Color(0xFF475569),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ),
          const Divider(height: 1, color: Color(0xFFE2E8F0)),

          // Live Route Summary Pill
          if (_dailyData != null)
            Container(
              margin: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: const Color(0xFFEFF6FF),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFBFDBFE)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.insights_rounded, color: Color(0xFF1D4ED8), size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Today: ${_dailyData!.summary.formattedTotalCollected} Collected • ${_dailyData!.summary.totalReminders} Reminders',
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF1E3A8A),
                      ),
                    ),
                  ),
                  if (_isLoading)
                    const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF1D4ED8)),
                    ),
                ],
              ),
            ),

          Expanded(
            child: RefreshIndicator(
              color: const Color(0xFF1D4ED8),
              onRefresh: () => _fetchDailyEntries(),
              child: _isLoading && stopsToday.isEmpty
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(40),
                        child: CircularProgressIndicator(color: Color(0xFF1D4ED8)),
                      ),
                    )
                  : stopsToday.isEmpty
                      ? const SingleChildScrollView(
                          physics: AlwaysScrollableScrollPhysics(),
                          child: Padding(
                            padding: EdgeInsets.only(top: 80),
                            child: _EmptyRouteState(),
                          ),
                        )
                  : ListView.builder(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                      itemCount: stopsToday.length,
                      itemBuilder: (context, index) => Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: _StopCard(
                          stop: stopsToday[index],
                          onTap: () => _showStopActionSheet(stopsToday[index]),
                        ),
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StopCard extends StatelessWidget {
  final RouteStopModel stop;
  final VoidCallback onTap;

  const _StopCard({
    required this.stop,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.03),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 30,
                      height: 30,
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(
                        color: Color(0xFFEFF6FF),
                        shape: BoxShape.circle,
                      ),
                      child: Text(
                        '${stop.sequence}',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF1D4ED8),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            stop.customerName,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF0F172A),
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: 3),
                          Row(
                            children: [
                              const Icon(Icons.location_on_outlined, size: 13, color: Color(0xFF64748B)),
                              const SizedBox(width: 3),
                              Flexible(
                                child: Text(
                                  stop.city,
                                  style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const Icon(
                      Icons.chevron_right_rounded,
                      color: Color(0xFF94A3B8),
                      size: 22,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Flexible(
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: Text.rich(
                          TextSpan(
                            children: [
                              const TextSpan(
                                text: 'Outstanding: ',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF64748B),
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                              TextSpan(
                                text: stop.outstanding,
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.bold,
                                  color: Color(0xFF1E40AF),
                                ),
                              ),
                            ],
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: stop.status.bgColor,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            stop.status == StopStatus.delivered
                                ? Icons.check_circle_rounded
                                : stop.status == StopStatus.inTransit
                                    ? Icons.schedule_rounded
                                    : Icons.arrow_forward_rounded,
                            size: 13,
                            color: stop.status.fgColor,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            stop.status == StopStatus.delivered
                                ? 'Collected'
                                : stop.status == StopStatus.inTransit
                                    ? 'Follow-up'
                                    : 'Collect',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.bold,
                              color: stop.status.fgColor,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyRouteState extends StatelessWidget {
  const _EmptyRouteState();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: const BoxDecoration(color: Color(0xFFF1F5F9), shape: BoxShape.circle),
              child: const Icon(Icons.map_outlined, size: 34, color: Color(0xFF94A3B8)),
            ),
            const SizedBox(height: 16),
            const Text(
              'No visits planned',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
            ),
            const SizedBox(height: 4),
            const Text(
              'There are no stops assigned to you for this day.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
            ),
          ],
        ),
      ),
    );
  }
}
