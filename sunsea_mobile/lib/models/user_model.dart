/// User model representing the authenticated user profile matching the Sunsea Node.js backend.
class UserModel {
  final String id;
  final String name;
  final String email;
  final String? username;
  final String? avatarUrl;
  final String? token;
  final String? role;
  final String? status;
  final bool isSuperAdmin;
  final String? employeeId;
  final String? accessTokenExpiresAt;

  final String? salesRepId;
  final String? repCode;

  const UserModel({
    required this.id,
    required this.name,
    required this.email,
    this.username,
    this.avatarUrl,
    this.token,
    this.role,
    this.status,
    this.isSuperAdmin = false,
    this.employeeId,
    this.accessTokenExpiresAt,
    this.salesRepId,
    this.repCode,
  });

  /// Factory constructor to parse both the nested user object or direct JSON
  factory UserModel.fromJson(
    Map<String, dynamic> json, {
    String? token,
    String? accessTokenExpiresAt,
  }) {
    return UserModel(
      id: (json['userId'] ?? json['id'] ?? '').toString(),
      name: (json['fullName'] ?? json['name'] ?? json['username'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      username: json['username'] as String?,
      avatarUrl: json['avatarUrl'] as String? ?? json['avatar_url'] as String?,
      token: token ?? json['accessToken'] as String? ?? json['token'] as String?,
      role: () {
        final rawRole = json['role'] ?? json['roleId'] ?? json['roleName'];
        if (rawRole is Map) {
          return (rawRole['name'] ?? rawRole['title'] ?? rawRole['role'] ?? '').toString();
        }
        return rawRole?.toString() ?? 'Sales Representative';
      }(),
      status: json['status'] as String?,
      isSuperAdmin: json['isSuperAdmin'] as bool? ?? false,
      employeeId: (json['employeeId'] ?? json['employee_id'])?.toString(),
      accessTokenExpiresAt: accessTokenExpiresAt ?? json['accessTokenExpiresAt'] as String?,
      salesRepId: (json['salesRepId'] ?? json['sales_rep_id'])?.toString(),
      repCode: (json['repCode'] ?? json['rep_code'])?.toString(),
    );
  }

  /// Whether the user has the Sales Representative role authorized for this mobile app.
  bool get isSalesRepresentative {
    final r = (role ?? 'Sales Representative').trim().toLowerCase().replaceAll(RegExp(r'[\s_-]+'), ' ');
    if (r == 'admin' ||
        r == 'superadmin' ||
        r == 'warehouse' ||
        r == 'accountant' ||
        r == 'customer') {
      return false;
    }
    return true;
  }

  /// Parses the full API response: { "data": { "accessToken": "...", "accessTokenExpiresAt": "...", "user": {...} } }
  factory UserModel.fromApiResponse(Map<String, dynamic> responseJson) {
    final data = responseJson['data'] as Map<String, dynamic>? ?? {};
    final userJson = data['user'] as Map<String, dynamic>? ?? {};
    final token = data['accessToken'] as String?;
    final expiresAt = data['accessTokenExpiresAt'] as String?;

    return UserModel.fromJson(
      userJson,
      token: token,
      accessTokenExpiresAt: expiresAt,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'userId': id,
      'fullName': name,
      'email': email,
      if (username != null) 'username': username,
      if (avatarUrl != null) 'avatarUrl': avatarUrl,
      if (token != null) 'accessToken': token,
      if (role != null) 'roleId': role,
      if (status != null) 'status': status,
      'isSuperAdmin': isSuperAdmin,
      if (employeeId != null) 'employeeId': employeeId,
      if (accessTokenExpiresAt != null) 'accessTokenExpiresAt': accessTokenExpiresAt,
    };
  }

  UserModel copyWith({
    String? id,
    String? name,
    String? email,
    String? username,
    String? avatarUrl,
    String? token,
    String? role,
    String? status,
    bool? isSuperAdmin,
    String? employeeId,
    String? accessTokenExpiresAt,
    String? salesRepId,
    String? repCode,
  }) {
    return UserModel(
      id: id ?? this.id,
      name: name ?? this.name,
      email: email ?? this.email,
      username: username ?? this.username,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      token: token ?? this.token,
      role: role ?? this.role,
      status: status ?? this.status,
      isSuperAdmin: isSuperAdmin ?? this.isSuperAdmin,
      employeeId: employeeId ?? this.employeeId,
      accessTokenExpiresAt: accessTokenExpiresAt ?? this.accessTokenExpiresAt,
      salesRepId: salesRepId ?? this.salesRepId,
      repCode: repCode ?? this.repCode,
    );
  }

  @override
  String toString() =>
      'UserModel(id: $id, name: $name, email: $email, role: $role, employeeId: $employeeId, token: ${token != null ? "exists" : "null"})';
}
