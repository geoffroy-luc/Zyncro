import 'package:zyncro/features/groups/domain/entities/group_member.dart';
import 'package:zyncro/shared/data/mappers/firestore_codec.dart';

/// Champs Firestore d'un membre (`groups/{gid}/members/{uid}`).
abstract final class GroupMemberFields {
  static const uid = 'uid';
  static const displayName = 'displayName';
  static const role = 'role';
  static const joinedAt = 'joinedAt';
  static const photoUrl = 'photoUrl';
  static const showProfilePhoto = 'showProfilePhoto';
  static const lastReadMessageId = 'lastReadMessageId';
  static const lastReadAt = 'lastReadAt';
}

/// Valeurs de `role` stockées (contrat avec les rules et la v1.1.3).
abstract final class GroupRoles {
  static const owner = 'owner';
  static const member = 'member';
}

abstract final class GroupMemberMapper {
  static GroupMember fromFirestore(
    Map<String, dynamic> map, {
    String fallbackUid = '',
  }) {
    // Lecture tolérante : un pseudo au mauvais type faisait ignorer le
    // document, et le membre devenait invisible tout en gardant l'accès.
    return GroupMember(
      uid:
          FirestoreCodec.stringOrNull(map[GroupMemberFields.uid]) ??
          fallbackUid,
      displayName:
          FirestoreCodec.stringOrNull(map[GroupMemberFields.displayName]) ??
          'Membre',
      role:
          FirestoreCodec.stringOrNull(map[GroupMemberFields.role]) ??
          GroupRoles.member,
      joinedAt: FirestoreCodec.dateOrNull(map[GroupMemberFields.joinedAt]),
      photoUrl: FirestoreCodec.stringOrNull(map[GroupMemberFields.photoUrl]),
      showProfilePhoto:
          FirestoreCodec.boolOrNull(map[GroupMemberFields.showProfilePhoto]) ??
          true,
      lastReadMessageId: FirestoreCodec.stringOrNull(
        map[GroupMemberFields.lastReadMessageId],
      ),
      lastReadAt: FirestoreCodec.dateOrNull(map[GroupMemberFields.lastReadAt]),
    );
  }
}
