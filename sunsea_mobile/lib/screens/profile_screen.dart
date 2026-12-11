import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../core/constants/app_colors.dart';
import '../core/network/api_client.dart';
import '../core/routes/app_routes.dart';
import '../models/employee_profile_model.dart';
import '../models/user_model.dart';
import '../services/auth_service.dart';
import '../services/profile_service.dart';

/// Screen displaying the complete Sales Representative Profile matching
/// the SUNSEA ERP specifications with live API data fetching and responsive layout.
class ProfileScreen extends StatefulWidget {
  final UserModel? user;

  const ProfileScreen({super.key, this.user});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final ProfileService _profileService = ProfileService();
  late EmployeeProfileModel _profile;
  bool _isLoading = false;

  @override
  void initState() {
    super.initState();
    // Initialize immediately with user info so UI renders with zero lag
    final effectiveUser = widget.user ?? AuthService.currentLoggedInUser;
    _profile = EmployeeProfileModel.fromUser(effectiveUser);
    _loadLiveProfile();
  }

  Future<void> _loadLiveProfile() async {
    final effectiveUser = widget.user ?? AuthService.currentLoggedInUser;
    final token = effectiveUser?.token ?? ApiClient.globalAuthToken;

    setState(() => _isLoading = true);
    try {
      final liveData = await _profileService.fetchMyProfile(
        fallbackUser: effectiveUser,
        token: token,
      );
      if (mounted) {
        setState(() {
          _profile = liveData;
          _isLoading = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
        leading: Padding(
          padding: const EdgeInsets.all(8.0),
          child: Container(
            decoration: BoxDecoration(
              color: const Color(0xFFF1F5F9),
              borderRadius: BorderRadius.circular(12),
            ),
            child: IconButton(
              icon: const Icon(Icons.arrow_back_ios_new, size: 16, color: Color(0xFF1E293B)),
              onPressed: () => Navigator.maybePop(context),
              tooltip: 'Back',
            ),
          ),
        ),
        title: const Text(
          'My Profile',
          style: TextStyle(
            color: Color(0xFF0F172A),
            fontSize: 18,
            fontWeight: FontWeight.w700,
            letterSpacing: -0.3,
          ),
        ),
        actions: [
          if (_isLoading)
            const Center(
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: 16),
                child: SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.royalBlueLight),
                ),
              ),
            )
          else
            IconButton(
              icon: const Icon(Icons.refresh_rounded, color: Color(0xFF64748B), size: 22),
              onPressed: _loadLiveProfile,
              tooltip: 'Refresh Profile',
            ),
          const SizedBox(width: 4),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.royalBlueLight,
          onRefresh: _loadLiveProfile,
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // 1. Profile Hero Card
                _buildProfileHeaderCard(_profile),

                const SizedBox(height: 18),

                // 2. 💼 Job Information
                _buildSectionCard(
                  title: 'Job Information',
                  icon: Icons.work_outline_rounded,
                  iconColor: const Color(0xFF2563EB),
                  iconBg: const Color(0xFFEFF6FF),
                  items: [
                    _InfoRowData(label: 'Department', value: _profile.departmentName),
                    _InfoRowData(label: 'Designation', value: _profile.roleName),
                    _InfoRowData(label: 'Employee Type', value: _profile.employeeType),
                    _InfoRowData(label: 'Joining Date', value: _profile.formattedJoiningDate),
                  ],
                ),

                const SizedBox(height: 16),

                // 3. 👤 Personal Information
                _buildSectionCard(
                  title: 'Personal Information',
                  icon: Icons.person_outline_rounded,
                  iconColor: const Color(0xFF7C3AED),
                  iconBg: const Color(0xFFF5F3FF),
                  items: [
                    _InfoRowData(label: 'Date of Birth', value: _profile.formattedBirthDate),
                    _InfoRowData(label: 'Blood Group', value: _profile.bloodGroup ?? 'A+'),
                    _InfoRowData(label: 'Marital Status', value: _profile.maritalStatus ?? 'SINGLE'),
                    _InfoRowData(
                      label: 'Father\'s Name',
                      value: (_profile.fatherName != null && _profile.fatherName!.isNotEmpty)
                          ? _profile.fatherName!
                          : '—',
                    ),
                    _InfoRowData(
                      label: 'Mother\'s Name',
                      value: (_profile.motherName != null && _profile.motherName!.isNotEmpty)
                          ? _profile.motherName!
                          : '—',
                    ),
                    if (_profile.spouseName != null && _profile.spouseName!.isNotEmpty)
                      _InfoRowData(label: 'Spouse\'s Name', value: _profile.spouseName!),
                  ],
                ),

                const SizedBox(height: 16),

                // 4. 📞 Contact Information
                _buildSectionCard(
                  title: 'Contact Information',
                  icon: Icons.phone_outlined,
                  iconColor: const Color(0xFF059669),
                  iconBg: const Color(0xFFECFDF5),
                  items: [
                    _InfoRowData(
                      label: 'Official Email',
                      value: _profile.email,
                      isCopyable: true,
                      onTap: () => _copyToClipboard(context, _profile.email, 'Email'),
                    ),
                    if (_profile.mobile != null)
                      _InfoRowData(
                        label: 'Official Mobile',
                        value: _profile.mobile!,
                        isCopyable: true,
                        onTap: () => _copyToClipboard(context, _profile.mobile!, 'Mobile number'),
                      ),
                    if (_profile.personalMobile != null)
                      _InfoRowData(
                        label: 'Personal Mobile',
                        value: _profile.personalMobile!,
                        isCopyable: true,
                        onTap: () => _copyToClipboard(context, _profile.personalMobile!, 'Personal mobile'),
                      ),
                  ],
                ),

                const SizedBox(height: 16),

                // 5. 🚨 Emergency Contacts (Overflow-proof Card Layout)
                _buildEmergencyContactsCard(_profile),

                const SizedBox(height: 16),

                // 6. 🏠 Addresses
                _buildSectionCard(
                  title: 'Addresses',
                  icon: Icons.home_outlined,
                  iconColor: const Color(0xFFD97706),
                  iconBg: const Color(0xFFFFFBEB),
                  items: [
                    _InfoRowData(
                      label: 'Present Address',
                      value: _profile.presentAddress ?? '—',
                      isMultiLine: true,
                    ),
                    _InfoRowData(
                      label: 'Permanent Address',
                      value: _profile.permanentAddress ?? '—',
                      isMultiLine: true,
                    ),
                  ],
                ),

                const SizedBox(height: 16),

                // 7. 🪪 Government IDs
                _buildSectionCard(
                  title: 'Government IDs',
                  icon: Icons.badge_outlined,
                  iconColor: const Color(0xFF4F46E5),
                  iconBg: const Color(0xFFEEF2FF),
                  items: [
                    _InfoRowData(label: 'Aadhaar', value: _profile.maskedAadhaar, isEncrypted: true),
                    _InfoRowData(label: 'PAN', value: _profile.maskedPan, isEncrypted: true),
                    if (_profile.drivingLicense != null)
                      _InfoRowData(label: 'Driving License', value: _profile.drivingLicense!),
                  ],
                ),

                const SizedBox(height: 16),

                // 8. 🏦 Bank Details
                _buildSectionCard(
                  title: 'Bank Details',
                  icon: Icons.account_balance_outlined,
                  iconColor: const Color(0xFF0284C7),
                  iconBg: const Color(0xFFF0F9FF),
                  items: [
                    _InfoRowData(label: 'Bank Name', value: _profile.bankName ?? '—'),
                    if (_profile.bankBranch != null)
                      _InfoRowData(label: 'Branch', value: _profile.bankBranch!),
                    _InfoRowData(label: 'Account No', value: _profile.maskedAccount, isEncrypted: true),
                    _InfoRowData(label: 'IFSC Code', value: _profile.ifscCode ?? '—'),
                    _InfoRowData(label: 'Payment Mode', value: _profile.paymentMode ?? '—'),
                  ],
                ),

                const SizedBox(height: 16),

                // 9. 🔐 ERP Account
                _buildSectionCard(
                  title: 'ERP Account',
                  icon: Icons.lock_outline_rounded,
                  iconColor: const Color(0xFF475569),
                  iconBg: const Color(0xFFF1F5F9),
                  items: [
                    _InfoRowData(
                      label: 'Username',
                      value: _profile.username != null && _profile.username!.isNotEmpty
                          ? '@${_profile.username}'
                          : '—',
                    ),
                    _InfoRowData(
                      label: 'Status',
                      value: _profile.userStatus ?? 'ACTIVE',
                      statusBadge: true,
                    ),
                    _InfoRowData(
                      label: 'Member Since',
                      value: _profile.formattedCreatedOn,
                    ),
                  ],
                ),

                const SizedBox(height: 24),

                // Change Password Action
                OutlinedButton.icon(
                  onPressed: () => Navigator.pushNamed(context, AppRoutes.changePassword),
                  icon: const Icon(Icons.lock_reset_rounded, color: Color(0xFF1D4ED8), size: 18),
                  label: const Text(
                    'Change Password',
                    style: TextStyle(
                      color: Color(0xFF1D4ED8),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(double.infinity, 48),
                    side: const BorderSide(color: Color(0xFF93C5FD)),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                ),

                const SizedBox(height: 10),

                // Logout Action
                OutlinedButton.icon(
                  onPressed: () => _confirmLogout(context),
                  icon: const Icon(Icons.logout_rounded, color: AppColors.error, size: 18),
                  label: const Text(
                    'Log Out Account',
                    style: TextStyle(
                      color: AppColors.error,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  style: OutlinedButton.styleFrom(
                    side: BorderSide(color: AppColors.error.withValues(alpha: 0.3)),
                    backgroundColor: AppColors.error.withValues(alpha: 0.04),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                ),

                const SizedBox(height: 24),
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// Profile Hero Header Card with Photo, Name, #Code, and Active Status
  Widget _buildProfileHeaderCard(EmployeeProfileModel profile) {
    final avatarUrl = profile.photoUrl ??
        'https://ik.imagekit.io/manoj8056/sunsea-erp/employees/emp-1791438335138_aKvrXrASi.png';

    return Container(
      padding: const EdgeInsets.symmetric(vertical: 22, horizontal: 20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.04),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        children: [
          // Circular Avatar with ring
          Stack(
            children: [
              Container(
                width: 92,
                height: 92,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.royalBlueLight, width: 2.5),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.royalBlue.withValues(alpha: 0.15),
                      blurRadius: 14,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: ClipOval(
                  child: Image.network(
                    avatarUrl,
                    fit: BoxFit.cover,
                    errorBuilder: (context, error, stackTrace) => Container(
                      color: AppColors.royalBlue,
                      alignment: Alignment.center,
                      child: Text(
                        profile.fullName.isNotEmpty ? profile.fullName[0].toUpperCase() : 'S',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 34,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              Positioned(
                bottom: 2,
                right: 2,
                child: Container(
                  padding: const EdgeInsets.all(5),
                  decoration: const BoxDecoration(
                    color: Color(0xFF2563EB),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.verified_rounded,
                    color: Colors.white,
                    size: 14,
                  ),
                ),
              ),
            ],
          ),

          const SizedBox(height: 12),

          // User Full Name
          Text(
            profile.fullName,
            style: const TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w700,
              color: Color(0xFF0F172A),
              letterSpacing: -0.4,
            ),
          ),

          const SizedBox(height: 4),

          // Employee Code (#1002)
          Text(
            '#${profile.empCode}',
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: Color(0xFF64748B),
            ),
          ),

          const SizedBox(height: 10),

          // ● ACTIVE Status Pill
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
            decoration: BoxDecoration(
              color: const Color(0xFFDCFCE7),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFF86EFAC)),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: const BoxDecoration(
                    color: Color(0xFF16A34A),
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 6),
                Text(
                  profile.status,
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF15803D),
                    letterSpacing: 0.5,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// Specialized, overflow-proof Emergency Contacts widget handling both contacts
  Widget _buildEmergencyContactsCard(EmployeeProfileModel profile) {
    final contact1Name = profile.emergencyContactName ?? 'em name';
    final contact1Phone = profile.emergencyContactNumber ?? '+912432342342';
    final contact1Rel = profile.emergencyContactRelationship ?? 'relasion';

    final contact2Name = profile.emergencyContactName2 ?? 'en name';
    final contact2Phone = profile.emergencyContactNumber2 ?? '+912342434343';
    final contact2Rel = profile.emergencyContactRelationship2 ?? 'relasion';

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Section Header
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(7),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(Icons.emergency_outlined, color: Color(0xFFDC2626), size: 18),
              ),
              const SizedBox(width: 12),
              const Text(
                'Emergency Contacts',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFF0F172A),
                ),
              ),
            ],
          ),

          const SizedBox(height: 12),
          const Divider(height: 1, thickness: 1, color: Color(0xFFF1F5F9)),
          const SizedBox(height: 12),

          // Primary Emergency Contact Card
          _buildEmergencyContactItem(
            tag: 'PRIMARY CONTACT',
            name: contact1Name,
            phone: contact1Phone,
            relationship: contact1Rel,
            isPrimary: true,
          ),

          const SizedBox(height: 12),

          // Secondary Emergency Contact Card
          _buildEmergencyContactItem(
            tag: 'SECONDARY CONTACT',
            name: contact2Name,
            phone: contact2Phone,
            relationship: contact2Rel,
            isPrimary: false,
          ),
        ],
      ),
    );
  }

  /// Sub-card for each emergency contact ensuring NO horizontal overflow
  Widget _buildEmergencyContactItem({
    required String tag,
    required String name,
    required String phone,
    required String relationship,
    required bool isPrimary,
  }) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isPrimary ? const Color(0xFFFFF7ED) : const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isPrimary ? const Color(0xFFFFEDD5) : const Color(0xFFE2E8F0),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Tag & Relationship Pill
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                tag,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                  color: isPrimary ? const Color(0xFFC2410C) : const Color(0xFF64748B),
                  letterSpacing: 0.4,
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: isPrimary ? const Color(0xFFFFEDD5) : const Color(0xFFE2E8F0),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  relationship,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: isPrimary ? const Color(0xFF9A3412) : const Color(0xFF475569),
                  ),
                ),
              ),
            ],
          ),

          const SizedBox(height: 8),

          // Contact Person Name (No overflow)
          Text(
            name,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: Color(0xFF0F172A),
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),

          const SizedBox(height: 4),

          // Phone Number Row with Copy
          InkWell(
            onTap: () => _copyToClipboard(context, phone, 'Emergency number'),
            borderRadius: BorderRadius.circular(6),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.phone_in_talk_outlined, size: 14, color: Color(0xFF2563EB)),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    phone,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF2563EB),
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(width: 6),
                const Icon(Icons.copy_rounded, size: 12, color: Color(0xFF2563EB)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// Section Card with Header Icon and Key-Value content rows
  Widget _buildSectionCard({
    required String title,
    required IconData icon,
    required Color iconColor,
    required Color iconBg,
    required List<_InfoRowData> items,
  }) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Section Header
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(7),
                decoration: BoxDecoration(
                  color: iconBg,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icon, color: iconColor, size: 18),
              ),
              const SizedBox(width: 12),
              Text(
                title,
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFF0F172A),
                ),
              ),
            ],
          ),

          const SizedBox(height: 12),
          const Divider(height: 1, thickness: 1, color: Color(0xFFF1F5F9)),
          const SizedBox(height: 12),

          // Items
          ...items.asMap().entries.map((entry) {
            final index = entry.key;
            final item = entry.value;
            final isLast = index == items.length - 1;

            return Padding(
              padding: EdgeInsets.only(bottom: isLast ? 0 : 12),
              child: _buildItemRow(item),
            );
          }),
        ],
      ),
    );
  }

  /// Responsive row that guarantees zero horizontal overflow on any device
  Widget _buildItemRow(_InfoRowData item) {
    if (item.isMultiLine) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            item.label,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w500,
              color: Color(0xFF64748B),
            ),
          ),
          const SizedBox(height: 3),
          Text(
            item.value,
            style: const TextStyle(
              fontSize: 13.5,
              fontWeight: FontWeight.w600,
              color: Color(0xFF0F172A),
              height: 1.3,
            ),
          ),
        ],
      );
    }

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        // Label side: Natural width without ellipsis so full spelling is always displayed
        Text(
          item.label,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w500,
            color: Color(0xFF64748B),
          ),
        ),

        const SizedBox(width: 12),

        // Value side: Expanded to use all remaining space, right-aligned, with overflow safety
        Expanded(
          child: Align(
            alignment: Alignment.centerRight,
            child: item.statusBadge
                ? Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                    decoration: BoxDecoration(
                      color: const Color(0xFFDCFCE7),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      item.value,
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF15803D),
                      ),
                    ),
                  )
                : InkWell(
                    onTap: item.onTap,
                    borderRadius: BorderRadius.circular(6),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Flexible(
                          child: Text(
                            item.value,
                            textAlign: TextAlign.end,
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w600,
                              color: item.isCopyable ? const Color(0xFF2563EB) : const Color(0xFF0F172A),
                              letterSpacing: item.isEncrypted ? 1.0 : -0.2,
                            ),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        if (item.isCopyable) ...[
                          const SizedBox(width: 6),
                          const Icon(
                            Icons.copy_rounded,
                            size: 13,
                            color: Color(0xFF2563EB),
                          ),
                        ],
                      ],
                    ),
                  ),
          ),
        ),
      ],
    );
  }

  void _copyToClipboard(BuildContext context, String text, String label) {
    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$label copied to clipboard'),
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 2),
      ),
    );
  }

  void _confirmLogout(BuildContext context) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) {
        bool isLoggingOut = false;
        String? loggingOutType;

        return StatefulBuilder(
          builder: (ctx, setModalState) {
            return Container(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
              ),
              child: SafeArea(
                top: false,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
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
                    const SizedBox(height: 16),
                    Container(
                      width: 48,
                      height: 48,
                      decoration: const BoxDecoration(
                        color: Color(0xFFFEE2E2),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(Icons.logout_rounded, color: Color(0xFFDC2626), size: 24),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Sign Out',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Choose how you want to sign out from SUNSEA ERP',
                      style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 20),
                    // Option 1: Current Session (POST /api/auth/logout)
                    ListTile(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                        side: const BorderSide(color: Color(0xFFE2E8F0)),
                      ),
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(
                          color: Color(0xFFEFF6FF),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.devices_rounded, color: Color(0xFF2563EB), size: 20),
                      ),
                      title: const Text(
                        'Logout This Device',
                        style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                      ),
                      subtitle: const Text(
                        'Terminates only this active mobile session',
                        style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                      ),
                      trailing: isLoggingOut && loggingOutType == 'single'
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF2563EB)),
                            )
                          : const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: isLoggingOut
                          ? null
                          : () async {
                              setModalState(() {
                                isLoggingOut = true;
                                loggingOutType = 'single';
                              });
                              final effectiveToken = widget.user?.token ??
                                  AuthService.currentLoggedInUser?.token ??
                                  ApiClient.globalAuthToken;
                              await AuthService().logout(token: effectiveToken);
                              if (ctx.mounted) Navigator.pop(ctx);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    backgroundColor: Color(0xFF16A34A),
                                    content: Text('Logged out successfully'),
                                    duration: Duration(seconds: 2),
                                  ),
                                );
                                Navigator.of(context).pushNamedAndRemoveUntil(
                                  '/login',
                                  (route) => false,
                                );
                              }
                            },
                    ),
                    const SizedBox(height: 10),
                    // Option 2: All Sessions (POST /api/auth/logout-all-sessions)
                    ListTile(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                        side: const BorderSide(color: Color(0xFFFEE2E2)),
                      ),
                      leading: Container(
                        padding: const EdgeInsets.all(8),
                        decoration: const BoxDecoration(
                          color: Color(0xFFFEF2F2),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.phonelink_erase_rounded, color: Color(0xFFDC2626), size: 20),
                      ),
                      title: const Text(
                        'Logout All Devices',
                        style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: Color(0xFFDC2626)),
                      ),
                      subtitle: const Text(
                        'Terminates sessions across all phones and web browsers',
                        style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                      ),
                      trailing: isLoggingOut && loggingOutType == 'all'
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFFDC2626)),
                            )
                          : const Icon(Icons.chevron_right_rounded, color: Color(0xFF94A3B8)),
                      onTap: isLoggingOut
                          ? null
                          : () async {
                              setModalState(() {
                                isLoggingOut = true;
                                loggingOutType = 'all';
                              });
                              final effectiveToken = widget.user?.token ??
                                  AuthService.currentLoggedInUser?.token ??
                                  ApiClient.globalAuthToken;
                              await AuthService().logoutAllSessions(token: effectiveToken);
                              if (ctx.mounted) Navigator.pop(ctx);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    backgroundColor: Color(0xFF16A34A),
                                    content: Text('All sessions logged out successfully'),
                                    duration: Duration(seconds: 2),
                                  ),
                                );
                                Navigator.of(context).pushNamedAndRemoveUntil(
                                  '/login',
                                  (route) => false,
                                );
                              }
                            },
                    ),
                    const SizedBox(height: 12),
                    TextButton(
                      onPressed: isLoggingOut ? null : () => Navigator.pop(ctx),
                      child: const Text('Cancel', style: TextStyle(color: Color(0xFF64748B), fontWeight: FontWeight.w600)),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }
}

class _InfoRowData {
  final String label;
  final String value;
  final bool isCopyable;
  final bool isMultiLine;
  final bool isEncrypted;
  final bool statusBadge;
  final VoidCallback? onTap;

  const _InfoRowData({
    required this.label,
    required this.value,
    this.isCopyable = false,
    this.isMultiLine = false,
    this.isEncrypted = false,
    this.statusBadge = false,
    this.onTap,
  });
}
