import 'package:zyncro/features/groups/domain/entities/group.dart';
import 'package:zyncro/shared/data/mappers/firestore_codec.dart';

/// Champs Firestore d'un groupe (`groups/{gid}`).
abstract final class GroupFields {
  static const name = 'name';
  static const description = 'description';
  static const emoji = 'emoji';
  static const photoUrl = 'photoUrl';
  static const memberIds = 'memberIds';
  static const createdBy = 'createdBy';
  static const createdAt = 'createdAt';
  static const inviteCode = 'inviteCode';
}

abstract final class GroupMapper {
  static Group fromFirestore(String id, Map<String, dynamic> map) {
    // Lecture tolérante : tout membre peut écrire le document du groupe. Un
    // champ au mauvais type faisait échouer le mapper, et `mapDocsSafely`
    // retirait alors l'espace de la liste de **tous** ses membres.
    return Group(
      id: id,
      name: FirestoreCodec.stringOrNull(map[GroupFields.name]) ?? '',
      description: FirestoreCodec.stringOrNull(map[GroupFields.description]),
      emoji: FirestoreCodec.stringOrNull(map[GroupFields.emoji]),
      photoUrl: FirestoreCodec.stringOrNull(map[GroupFields.photoUrl]),
      memberIds: FirestoreCodec.lenientStringList(map[GroupFields.memberIds]),
      createdBy: FirestoreCodec.stringOrNull(map[GroupFields.createdBy]) ?? '',
      createdAt:
          FirestoreCodec.dateOrNull(map[GroupFields.createdAt]) ??
          DateTime.fromMillisecondsSinceEpoch(0),
      inviteCode: FirestoreCodec.stringOrNull(map[GroupFields.inviteCode]),
    );
  }

  static Map<String, dynamic> toFirestore(Group group) => {
    GroupFields.name: group.name,
    GroupFields.description: group.description,
    GroupFields.emoji: group.emoji,
    GroupFields.photoUrl: group.photoUrl,
    GroupFields.memberIds: group.memberIds,
    GroupFields.createdBy: group.createdBy,
    GroupFields.createdAt: FirestoreCodec.fromDate(group.createdAt),
    if (group.inviteCode != null) GroupFields.inviteCode: group.inviteCode,
  };
}
