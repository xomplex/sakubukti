'use strict';
const crypto = require('node:crypto');
const StellarSdk = require('@stellar/stellar-sdk');

const HORIZON = 'https://horizon-testnet.stellar.org';
const FRIENDBOT = 'https://friendbot.stellar.org';
const server = new StellarSdk.Horizon.Server(HORIZON);
const PASSPHRASE = StellarSdk.Networks.TESTNET;

function proofHash(url, views, campaignId) {
  if (!url || !campaignId || !Number.isFinite(views) || views < 0) {
    throw new Error('proof needs url, campaignId and non-negative views');
  }
  return crypto.createHash('sha256').update(`${campaignId}|${url}|${views}`).digest('hex');
}

// Pure state machine so judges can unit-test the rules without the network.
function nextState(state, event, ctx = {}) {
  const table = {
    created: { fund: 'funded' },
    funded: { submit_proof: 'proof_submitted', refund: 'refunded' },
    proof_submitted: { approve: 'released', reject: 'funded', refund: 'refunded' },
    released: {},
    refunded: {},
  };
  if (event === 'approve' && ctx.views < ctx.minViews) {
    throw new Error(`views ${ctx.views} below milestone ${ctx.minViews}`);
  }
  const next = table[state] && table[state][event];
  if (!next) throw new Error(`invalid transition ${state} --${event}-->`);
  return next;
}

async function friendbot(publicKey) {
  const res = await fetch(`${FRIENDBOT}/?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) throw new Error(`friendbot ${res.status}: ${await res.text()}`);
  return res.json();
}

async function submit(tx) {
  try {
    return await server.submitTransaction(tx);
  } catch (e) {
    const codes = e.response && e.response.data && e.response.data.extras;
    throw new Error(`submit failed: ${JSON.stringify(codes || e.message)}`);
  }
}

async function build(sourceKp, ops, memo) {
  const account = await server.loadAccount(sourceKp.publicKey());
  let builder = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: PASSPHRASE,
  });
  for (const op of ops) builder = builder.addOperation(op);
  if (memo) builder = builder.addMemo(StellarSdk.Memo.text(memo.slice(0, 28)));
  return builder.setTimeout(180).build();
}

// Brand funds a fresh escrow account, then hands control to brand+verifier
// 2-of-2 multisig (master weight 0): neither side can move funds alone.
async function createEscrow(brandKp, verifierKp, amountXlm) {
  const escrowKp = StellarSdk.Keypair.random();
  const fundTx = await build(brandKp, [
    StellarSdk.Operation.createAccount({
      destination: escrowKp.publicKey(),
      // +3 XLM buffer covers base reserve (signers/data) and fees,
      // so the full bounty amount stays releasable.
      startingBalance: String(Number(amountXlm) + 3),
    }),
  ], 'sakubukti:fund');
  fundTx.sign(brandKp);
  const fundResult = await submit(fundTx);

  const lockTx = await build(escrowKp, [
    StellarSdk.Operation.setOptions({
      masterWeight: 0,
      lowThreshold: 2,
      medThreshold: 2,
      highThreshold: 2,
      signer: { ed25519PublicKey: brandKp.publicKey(), weight: 1 },
    }),
    StellarSdk.Operation.setOptions({
      signer: { ed25519PublicKey: verifierKp.publicKey(), weight: 1 },
    }),
  ], 'sakubukti:lock-2of2');
  lockTx.sign(escrowKp);
  const lockResult = await submit(lockTx);
  return { escrowKp, fundHash: fundResult.hash, lockHash: lockResult.hash };
}

// Clipper anchors proof on-chain: manageData hash + memo, from own account.
async function anchorProof(clipperKp, campaignId, url, views) {
  const hash = proofHash(url, views, campaignId);
  const tx = await build(clipperKp, [
    StellarSdk.Operation.manageData({ name: `sb:${campaignId}`.slice(0, 64), value: hash.slice(0, 64) }),
  ], `sakubukti:proof:${campaignId}`);
  tx.sign(clipperKp);
  const result = await submit(tx);
  return { hash, txHash: result.hash };
}

// Release needs BOTH brand and verifier signatures (2-of-2 escrow).
async function release(escrowKp, brandKp, verifierKp, clipperPublicKey, amountXlm) {
  const tx = await build(escrowKp, [
    StellarSdk.Operation.payment({
      destination: clipperPublicKey,
      asset: StellarSdk.Asset.native(),
      amount: String(amountXlm),
    }),
  ], 'sakubukti:release');
  tx.sign(brandKp);
  tx.sign(verifierKp);
  const result = await submit(tx);
  return result.hash;
}

async function balance(publicKey) {
  const account = await server.loadAccount(publicKey);
  const native = account.balances.find((b) => b.asset_type === 'native');
  return native ? native.balance : '0';
}

module.exports = { proofHash, nextState, friendbot, createEscrow, anchorProof, release, balance, HORIZON };
