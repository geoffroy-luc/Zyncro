// ABUS D'UN MEMBRE (script avec son propre compte, hors de l'app) : valeurs
// au mauvais type ou hors bornes qui faisaient planter ou disparaître un
// écran partagé chez tous les membres. Chaque refus a son pendant légitime.
// Bob = simple membre de g1, Alice = propriétaire.
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteField } from 'firebase/firestore';
import {
  createEnv, as, seedGroup, messagePayload,
  doc, collection, setDoc, updateDoc, Timestamp, serverTimestamp,
  createGroup, joinGroup, regenerateInviteCode,
} from './helpers.mjs';

let env;
beforeAll(async () => { env = await createEnv(); });
afterAll(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seedGroup(env);
});

const G = 'g1';
const ko = (p) => assertFails(p);
const ok = (p) => assertSucceeds(p);
const bob = () => as(env, 'bob').firestore();
const alice = () => as(env, 'alice').firestore();

const expense = (extra = {}) => ({
  groupId: G, title: 'Courses', amount: 42.5, paidBy: 'bob', paidByName: 'bob',
  splitWith: ['alice', 'bob'], settled: false, category: 'Alimentation',
  date: Timestamp.now(), createdBy: 'bob', createdAt: Timestamp.now(),
  expenseType: 'expense', splitType: 'equal', ...extra,
});
const newExpense = (db, extra) => setDoc(doc(collection(db, `groups/${G}/expenses`)), expense(extra));

describe('montants de dépense', () => {
  it('NaN, infini, zéro, négatif ou absurde : refusés', async () => {
    for (const amount of [NaN, Infinity, -Infinity, 0, -5, 1e300]) {
      await ko(newExpense(bob(), { amount }));
    }
  });
  it('modifier une dépense existante vers NaN : refusé', async () => {
    const ref = doc(collection(bob(), `groups/${G}/expenses`));
    await ok(setDoc(ref, expense()));
    await ko(updateDoc(doc(alice(), ref.path), { amount: NaN }));
  });
  it('splitAmounts qui n\'est pas une map : refusé', async () => {
    await ko(newExpense(bob(), { splitAmounts: 'x', splitType: 'amount' }));
  });
  it('légitime : centimes, montant élevé, remboursement', async () => {
    await ok(newExpense(bob(), { amount: 0.01 }));
    await ok(newExpense(bob(), { amount: 999999.99 }));
    await ok(newExpense(bob(), {
      expenseType: 'reimbursement', splitType: 'amount', splitAmounts: { alice: 10 }, splitWith: ['alice'], amount: 10,
    }));
  });
});

describe('document du groupe', () => {
  it('emoji, photoUrl ou inviteCode au mauvais type : refusés', async () => {
    await ko(updateDoc(doc(bob(), `groups/${G}`), { emoji: 0 }));
    await ko(updateDoc(doc(bob(), `groups/${G}`), { photoUrl: false }));
    await ko(updateDoc(doc(bob(), `groups/${G}`), { inviteCode: 12 }));
  });
  it('réécrire createdAt : refusé', async () => {
    await ko(updateDoc(doc(bob(), `groups/${G}`), { createdAt: 'hier' }));
    await ko(updateDoc(doc(alice(), `groups/${G}`), { createdAt: Timestamp.now() }));
  });
  it('créer un groupe sans createdAt valide : refusé', async () => {
    await ko(setDoc(doc(bob(), 'groups/g2'), {
      name: 'X', description: null, emoji: '🏡', photoUrl: null, memberIds: ['bob'],
      createdBy: 'bob', createdAt: 'maintenant', inviteCode: 'ZZZ234',
    }));
  });
  it('légitime : effacer la photo, changer l\'emoji', async () => {
    await ok(updateDoc(doc(bob(), `groups/${G}`), { photoUrl: null }));
    await ok(updateDoc(doc(bob(), `groups/${G}`), { emoji: '🎉' }));
  });
});

describe('document membre', () => {
  const member = (db, uid) => doc(db, `groups/${G}/members/${uid}`);
  it('pseudo au mauvais type ou trop long : refusé (membre invisible)', async () => {
    await ko(updateDoc(member(bob(), 'bob'), { displayName: 0 }));
    await ko(updateDoc(member(bob(), 'bob'), { displayName: 'x'.repeat(51) }));
  });
  it('autres champs au mauvais type : refusés', async () => {
    await ko(updateDoc(member(bob(), 'bob'), { showProfilePhoto: 'oui' }));
    await ko(updateDoc(member(bob(), 'bob'), { lastReadAt: 'hier' }));
    await ko(updateDoc(member(bob(), 'bob'), { photoUrl: 3 }));
  });
  it('changer son uid : refusé', async () => {
    await ko(updateDoc(member(bob(), 'bob'), { uid: 'alice' }));
  });
  it('le propriétaire ne peut pas non plus écrire un mauvais type', async () => {
    await ko(updateDoc(member(alice(), 'bob'), { displayName: ['x'] }));
    await ko(updateDoc(member(alice(), 'bob'), { role: 'admin' }));
  });
  it('légitime : pseudo de 50 caractères, photo effacée', async () => {
    await ok(updateDoc(member(bob(), 'bob'), { displayName: 'x'.repeat(50) }));
    await ok(updateDoc(member(bob(), 'bob'), { photoUrl: null, showProfilePhoto: false }));
  });
});

describe('messages', () => {
  const send = (extra) => setDoc(doc(collection(bob(), `groups/${G}/messages`)), messagePayload(G, 'bob', extra));
  it('message de plus de 20 000 caractères : refusé', async () => {
    await ko(send({ content: 'x'.repeat(20001) }));
  });
  it('clé inconnue ou champ de réponse au mauvais type : refusés', async () => {
    await ko(send({ isAdmin: true }));
    await ko(send({ replyToContent: 5 }));
    await ko(send({ senderName: { x: 1 } }));
  });
  it('éditer son message en un pavé de plus de 20 000 caractères : refusé', async () => {
    await ko(updateDoc(doc(alice(), `groups/${G}/messages/m-alice`), { content: 'x'.repeat(20001) }));
  });
  it('reactions qui n\'est pas une map : refusé', async () => {
    await ko(updateDoc(doc(bob(), `groups/${G}/messages/m-alice`), { reactions: 'x' }));
  });
  it('légitime : message de 20 000 caractères, horodatage serveur', async () => {
    await ok(send({ content: 'x'.repeat(20000) }));
    await ok(send({ timestamp: serverTimestamp() }));
  });
});

describe('typing', () => {
  it('champs arbitraires : refusés', async () => {
    await ko(setDoc(doc(bob(), `groups/${G}/typing/bob`), { name: 'bob', payload: 'x'.repeat(1000) }));
    await ko(setDoc(doc(bob(), `groups/${G}/typing/bob`), { name: 7 }));
  });
});

describe('réglages d\'onglets', () => {
  const settings = (db) => doc(db, `groups/${G}/config/tabSettings`);
  it('mauvais types : refusés (création et mise à jour)', async () => {
    await ko(setDoc(settings(bob()), { expensesCurrency: 5 }, { merge: true }));
    await ok(setDoc(settings(bob()), { expensesCurrency: 'EUR' }, { merge: true }));
    await ko(setDoc(settings(bob()), { customColors: 'rouge' }, { merge: true }));
    await ko(setDoc(settings(bob()), { chatThemeColor: { x: 1 } }, { merge: true }));
    await ko(setDoc(settings(bob()), { calendarFilters: 'x' }, { merge: true }));
    await ko(setDoc(settings(bob()), { calendarFilters: { recurrenceOnly: 'oui' } }, { merge: true }));
    await ko(setDoc(settings(bob()), { expensesCategories: Array.from({ length: 201 }, () => ({})) }, { merge: true }));
  });
  it('légitime : effacer un champ (FieldValue.delete)', async () => {
    await ok(setDoc(settings(bob()), { homePhotoUrl: 'https://p' }, { merge: true }));
    await ok(setDoc(settings(bob()), { homePhotoUrl: deleteField() }, { merge: true }));
  });
});

// ── Revue du 2026-12-22 ─────────────────────────────────────────────────────

describe('codes d\'invitation cachés', () => {
  it('un membre crée un second code vers le groupe (porte dérobée) : refusé', async () => {
    await ko(setDoc(doc(bob(), 'invite_codes/H1DDEN'), { groupId: G, groupName: 'Famille', groupEmoji: '🏠' }));
  });
  it('légitime : création de groupe et régénération (même batch que le groupe)', async () => {
    await ok(createGroup(bob(), 'bob', { groupId: 'g2', code: 'GRP234' }));
    await ok(regenerateInviteCode(alice(), G, 'ABC234', 'NEW234'));
  });
});

describe('ancienneté (joinedAt)', () => {
  const member = (db, uid) => doc(db, `groups/${G}/members/${uid}`);
  it('se vieillir ou vieillir un autre membre : refusé', async () => {
    await ko(updateDoc(member(bob(), 'bob'), { joinedAt: Timestamp.fromMillis(0) }));
    await ko(updateDoc(member(alice(), 'bob'), { joinedAt: Timestamp.fromMillis(0) }));
    await ko(updateDoc(member(bob(), 'bob'), { joinedAt: deleteField() }));
  });
  it('créer un groupe avec une ancienneté choisie : refusé', async () => {
    const db = bob();
    const { writeBatch } = await import('firebase/firestore');
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups/g3'), {
      name: 'X', description: null, emoji: '🏡', photoUrl: null, memberIds: ['bob'],
      createdBy: 'bob', createdAt: Timestamp.now(), inviteCode: 'OLD234',
    });
    batch.set(doc(db, 'groups/g3/members/bob'), {
      uid: 'bob', displayName: 'bob', role: 'owner', joinedAt: Timestamp.fromMillis(0),
      photoUrl: null, showProfilePhoto: true,
    });
    await ko(batch.commit());
  });
  it('légitime : adhésion v1.1.3 (horodatage serveur)', async () => {
    await ok(joinGroup(as(env, 'carol').firestore(), 'carol', G));
  });
});

// Un champ facultatif au mauvais type rendait le document illisible, donc
// ignoré : une suppression déguisée, sans trace, qui faussait les soldes.
describe('suppression déguisée par un champ facultatif au mauvais type', () => {
  const event = (extra = {}) => ({
    groupId: G, title: 'Dîner', description: null, startDate: Timestamp.now(), endDate: null,
    location: null, createdBy: 'alice', createdAt: Timestamp.now(), participantIds: ['alice'], ...extra,
  });
  const note = (extra = {}) => ({
    groupId: G, title: 'Liste', content: '', isPinned: false, color: null, isChecklist: true,
    checklist: [{ text: 'Pain', done: false }], createdBy: 'alice',
    createdAt: Timestamp.now(), updatedAt: Timestamp.now(), ...extra,
  });
  const byAlice = async (col, data) => {
    const ref = doc(collection(alice(), `groups/${G}/${col}`));
    await ok(setDoc(ref, data));
    return doc(bob(), ref.path);
  };
  const weekly = { frequency: 'weekly', endType: 'count', count: 4 };

  it('dépense', async () => {
    const ref = await byAlice('expenses', expense({ createdBy: 'alice' }));
    for (const bad of [
      { category: 0 }, { paidByName: 1 }, { settled: 'oui' }, { updatedBy: [] },
      { splitType: 'zzz' }, { expenseType: 'zzz' }, { splitType: 3 },
      { recurrence: 'x' }, { recurrence: { frequency: 'zzz' } },
      { recurrence: { ...weekly, count: 'x' } }, { recurrence: { ...weekly, until: 'x' } },
    ]) await ko(updateDoc(ref, bad));
  });
  it('événement', async () => {
    const ref = await byAlice('events', event());
    for (const bad of [
      { description: 0 }, { location: 0 }, { color: 0 }, { creatorName: 0 }, { updatedBy: 0 },
      { endDate: 'x' }, { participantIds: 'x' }, { recurrence: { frequency: 0 } },
    ]) await ko(updateDoc(ref, bad));
  });
  it('note', async () => {
    const ref = await byAlice('notes', note());
    for (const bad of [
      { isPinned: 'x' }, { color: 0 }, { isChecklist: 1 }, { checklist: 'x' }, { updatedBy: 0 },
    ]) await ko(updateDoc(ref, bad));
  });
  it('légitime : modifier, vider ou supprimer ces champs', async () => {
    const e = await byAlice('expenses', expense({ createdBy: 'alice', recurrence: { frequency: 'monthly', endType: 'forever' } }));
    await ok(updateDoc(e, { category: null, updatedBy: 'bob', splitType: 'percentage', splitAmounts: { alice: 50, bob: 50 } }));
    await ok(updateDoc(e, { recurrence: { frequency: 'weekly', endType: 'until', until: Timestamp.now() } }));
    await ok(updateDoc(e, { recurrence: deleteField() }));
    const v = await byAlice('events', event({ color: '#FF0000', recurrence: weekly }));
    await ok(updateDoc(v, { color: deleteField(), recurrence: deleteField(), location: 'Ici', endDate: Timestamp.now() }));
    const n = await byAlice('notes', note());
    await ok(updateDoc(n, { isPinned: true, color: '#00FF00', checklist: [], updatedBy: 'bob' }));
  });
  it('légitime : un document hérité au champ invalide reste modifiable', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `groups/${G}/events/legacy`), event({ color: 12 })));
    await ok(updateDoc(doc(bob(), `groups/${G}/events/legacy`), { title: 'Corrigé' }));
  });
});
