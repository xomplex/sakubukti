'use strict';
/*
 * SakuBukti end-to-end demo on Stellar TESTNET (no real funds).
 * Brand locks a clipper-campaign bounty in a 2-of-2 escrow (brand+verifier),
 * clipper anchors proof of views on-chain, verifier approval releases payment.
 * Run: npm run demo
 */
const StellarSdk = require('@stellar/stellar-sdk');
const { friendbot, createEscrow, anchorProof, release, balance, nextState } = require('./escrow');

const CAMPAIGN = 'kampanye-klip-001';
const BOUNTY_XLM = '25';
const MIN_VIEWS = 1000;
const PROOF_URL = 'https://example.com/reel/kampanye-klip-001';
const PROOF_VIEWS = 1540;

async function main() {
  const brand = StellarSdk.Keypair.random();
  const verifier = StellarSdk.Keypair.random();
  const clipper = StellarSdk.Keypair.random();
  console.log('Funding testnet accounts via friendbot...');
  for (const kp of [brand, verifier, clipper]) await friendbot(kp.publicKey());
  console.log('brand   ', brand.publicKey());
  console.log('verifier', verifier.publicKey());
  console.log('clipper ', clipper.publicKey());

  let state = 'created';
  const escrow = await createEscrow(brand, verifier, BOUNTY_XLM);
  state = nextState(state, 'fund');
  console.log(`\nEscrow funded+locked 2-of-2: ${escrow.escrowKp.publicKey()}`);
  console.log('  fund tx:', escrow.fundHash);
  console.log('  lock tx:', escrow.lockHash);
  console.log('  escrow balance:', await balance(escrow.escrowKp.publicKey()), 'XLM (testnet)');

  const proof = await anchorProof(clipper, CAMPAIGN, PROOF_URL, PROOF_VIEWS);
  state = nextState(state, 'submit_proof');
  console.log(`\nProof anchored: ${PROOF_VIEWS} views (milestone ${MIN_VIEWS})`);
  console.log('  proof sha256:', proof.hash);
  console.log('  proof tx:    ', proof.txHash);

  const before = await balance(clipper.publicKey());
  state = nextState(state, 'approve', { views: PROOF_VIEWS, minViews: MIN_VIEWS });
  const releaseHash = await release(escrow.escrowKp, brand, verifier, clipper.publicKey(), BOUNTY_XLM);
  const after = await balance(clipper.publicKey());
  console.log('\nReleased with brand+verifier signatures:', releaseHash);
  console.log(`Clipper balance: ${before} -> ${after} XLM (testnet)`);
  console.log('Final state:', state);
  console.log('\nVerify on Stellar Expert (testnet):');
  for (const h of [escrow.fundHash, escrow.lockHash, proof.txHash, releaseHash]) {
    console.log(' https://stellar.expert/explorer/testnet/tx/' + h);
  }
}

main().catch((e) => { console.error('DEMO FAILED:', e.message); process.exit(1); });
