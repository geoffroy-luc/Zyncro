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
