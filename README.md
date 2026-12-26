# SakuBukti — milestone escrow for clipper campaigns on Stellar

**SakuBukti** ("proof pocket") fixes a real payment problem in Indonesia's
clipper economy: brands run short-video campaigns (podcast clips, product
clips) and pay creators per view milestone — but payment today is manual
bank transfer after screenshot proof, so clippers wait, brands fear fake
views, and nobody has a shared record.

SakuBukti puts the bounty in a **2-of-2 multisig escrow on Stellar**
(brand + verifier, master weight 0 — neither side can move funds alone),
anchors the clipper's proof (campaign id + post URL + view count, SHA-256)
on-chain via `manageData`, and releases payment only when the verifier
co-signs after the view milestone is met.

Built during **Stellar Hacks: Full Orbit** (DoraHacks, Dec 2026). Testnet only.

## Who it is for

- **Brands / campaign platforms** paying clippers per 1,000 views.
- **Clippers** who want the bounty visibly locked before they start work.
- **Verifiers** (platform ops) who check view counts and co-sign release.

## How to run

Requires Node.js 18+.

```bash
npm install
npm test     # unit tests for proof hashing + escrow state machine
npm run demo # full end-to-end flow on Stellar testnet
```

`npm run demo` creates fresh testnet accounts (friendbot), then:

1. Brand funds a new escrow account with the bounty (+ reserve buffer) and
   locks it to brand+verifier 2-of-2 multisig.
2. Clipper anchors proof of 1,540 views (milestone: 1,000) on-chain.
3. Brand + verifier co-sign the release; clipper balance increases by the
   full bounty. Transaction hashes are printed for verification.

No environment variables, no secrets, no real funds. Demo accounts are
throwaway testnet keypairs generated per run.

## Verified testnet run (26 Dec 2026)

- Fund escrow: `7d63b19028ad71b4aece3ecf9d5ebde29c34310414586047c8f3e5c6c5742374`
- Lock 2-of-2: `c117e04e0b0a383d615f1fbe2ef671d92900c205164f07769369bf131955729b`
- Anchor proof: `6008bfff881e97f0a0d673162924340a31319ac8fba41908dbb630fa43e7cab5`
- Release: `d7ab984b1c88c32feda81059a82507243c81d9fbdb49c1fa1b4d212d6901edd5`
- Escrow account: `GDW2KXLH7EOKDS27T4AYLKPWC5UXUMWFJSFJ4QMQ2RJ4PIYQ2XUVERE5`

Check any hash at https://stellar.expert/explorer/testnet

## Design notes

- Classic Stellar operations only (createAccount, setOptions multisig,
  manageData, payment) via `@stellar/stellar-sdk` — no Soroban contract,
  so there is no contract-upgrade or admin-key risk in the escrow itself.
- Escrow is funded with bounty + 3 XLM buffer so base reserve for the two
  extra signers never eats into the releasable bounty (found the hard way:
  `op_underfunded` on release without the buffer).
- The escrow rules are a pure state machine (`src/escrow.js: nextState`)
  with unit tests: approve below the view milestone throws, terminal
  states (`released`, `refunded`) are final.

## Honest limitations (work in progress)

- View counts are attested by the verifier, not fetched from TikTok/IG APIs
  yet — the on-chain anchor makes the attestation auditable, not trustless.
- Refund path exists in the state machine but the demo only exercises the
  release path; a production version needs a timelocked refund transaction.
- No web UI yet; CLI demo + library only. Mainnet use would need stablecoin
  (USDC) bounties and real key management — out of scope for the hackathon.

## License

MIT
