# Bitcoin Provider Documentation

## Accessing the Provider

```javascript
// Recommended
const btcProvider = window.unhosted.bitcoin;

// Alternatives
const btcProvider = window.btc;
const btcProvider = window.BitcoinProvider;
```

### Via `btc_providers` Array

The provider is also registered in the `window.btc_providers` array following the [WBIP004 standard](https://docs.xverse.app/sats-connect/wallet-providers):

```javascript
// Find Unhosted in btc_providers
const unhostedProviderInfo = window.btc_providers?.find(
  (p) => p.id === 'unhosted.bitcoin'
);

// Provider info structure
interface BTCProviderInfo {
  id: string;          // 'unhosted.bitcoin'
  name: string;        // 'Unhosted Wallet: Bitcoin'
  icon: string;        // SVG icon (data URI)
  webUrl?: string;     // 'https://unhosted.io'
  methods: string[];   // List of supported methods
}

// Supported methods listed in btc_providers
const methods = [
  'getInfo',
  'connect',
  'wallet_connect',
  'wallet_disconnect',
  'wallet_renouncePermissions',
  'wallet_requestPermissions',
  'wallet_getAccount',
  'wallet_getNetwork',
  'getAccounts',
  'getAddresses',
  'signMessage',
  'signPsbt',
  'sendTransfer',
  'getBalance',
];
```

> **Note:** `window.btc_providers` contains metadata only. To interact with the wallet, use `window.unhosted.bitcoin` or `window.btc` directly.

## Request Method Signature

```typescript
request(method: string, params?: any): Promise<any>
```

> **Note:** This differs from Ethereum's EIP-1193 format which uses `request({ method, params })`. The Bitcoin provider uses positional arguments: `request(method, params)` where `params` is a plain object (not wrapped in an array).

---

## Type Definitions

```typescript
interface WalletAddress {
  address: string;
  publicKey: string;
  purpose: 'payment';
  addressType: 'p2wpkh';
  network: 'Mainnet' | 'Testnet';
  walletType: 'software' | 'ledger';
}

interface Balance {
  confirmed: number;
  unconfirmed: number;
  total: number;
}

interface Network {
  type: 'Mainnet' | 'Testnet';
}

interface SignPsbtParams {
  signInputs?: Record<string, number[]>;  // Map of address to input indices
  broadcast?: boolean;                     // Broadcast after signing
}

interface SignPsbtResponse {
  psbt: string;   // Signed PSBT in base64
  txid?: string;  // Present if broadcast=true
}

interface SendTransferParams {
  from: string;
  to: string;
  value: number;    // satoshis
  feeRate?: number; // sat/vbyte
}
```

---

## Methods

### `getInfo`

Returns wallet metadata.

```typescript
getInfo(): Promise<{
  name: string;
  version: string;
  icon: string;
  methods: string[];
}>
```

**Usage:**

```javascript
const info = await btcProvider.getInfo();
// or
const info = await btcProvider.request('getInfo');
```

---

### `connect`

Connects the wallet to the current dApp.

```typescript
connect(): Promise<{ addresses: WalletAddress[] }>
```

**Usage:**

```javascript
const { addresses } = await btcProvider.connect();
// or
const { addresses } = await btcProvider.request('connect');
```

---

### `wallet_connect`

Connects the wallet (Xverse compatibility).

```typescript
wallet_connect(): Promise<{ addresses: WalletAddress[] }>
```

**Usage:**

```javascript
const { addresses } = await btcProvider.wallet_connect();
// or
const { addresses } = await btcProvider.request('wallet_connect');
```

---

### `wallet_requestPermissions`

Requests permissions (Xverse compatibility). If not already connected, triggers a connect flow.

```typescript
wallet_requestPermissions(): Promise<void>
```

**Usage:**

```javascript
await btcProvider.wallet_requestPermissions();
// or
await btcProvider.request('wallet_requestPermissions');
```

---

### `disconnect`

Disconnects the wallet from the current dApp.

```typescript
disconnect(): Promise<void>
```

**Usage:**

```javascript
await btcProvider.disconnect();
// or
await btcProvider.request('disconnect');
```

---

### `getAddresses`

Returns Bitcoin addresses for the current account.

```typescript
getAddresses(): Promise<{ addresses: WalletAddress[] }>
```

**Usage:**

```javascript
const { addresses } = await btcProvider.getAddresses();
// or
const { addresses } = await btcProvider.request('getAddresses');
```

---

### `getAccounts`

Returns Bitcoin accounts for the current wallet.

```typescript
getAccounts(): Promise<WalletAddress[]>
```

**Usage:**

```javascript
const accounts = await btcProvider.getAccounts();
// or
const accounts = await btcProvider.request('getAccounts');
```

---

### `wallet_getAccount`

Returns the current Bitcoin account (Xverse compatibility).

```typescript
wallet_getAccount(): Promise<{
  walletType: 'software' | 'ledger';
  id: string;                         // Account address
  addresses: WalletAddress[];
}>
```

**Usage:**

```javascript
const account = await btcProvider.wallet_getAccount();
// or
const account = await btcProvider.request('wallet_getAccount');
```

---

### `getBalance`

Returns balance for an address. Defaults to current account if no address provided.

```typescript
getBalance(address?: string): Promise<Balance>
```

**Usage:**

```javascript
// Current account balance
const balance = await btcProvider.getBalance();
// or
const balance = await btcProvider.request('getBalance');

// Specific address balance
const balance = await btcProvider.getBalance('bc1q...');
// or
const balance = await btcProvider.request('getBalance', { address: 'bc1q...' });
```

---

### `wallet_getNetwork`

Returns the current network (Xverse compatibility).

```typescript
wallet_getNetwork(): Promise<{ bitcoin: { name: 'Mainnet' | 'Testnet' } }>
```

**Usage:**

```javascript
const network = await btcProvider.wallet_getNetwork();
// or
const network = await btcProvider.request('wallet_getNetwork');
```

---

### `wallet_changeNetwork`

Switches between Mainnet and Testnet (Xverse compatibility).

> **Note:** Network switching is not yet fully supported.

```typescript
wallet_changeNetwork(network: 'Mainnet' | 'Testnet'): Promise<void>
```

**Usage:**

```javascript
await btcProvider.wallet_changeNetwork('Testnet');
// or
await btcProvider.request('wallet_changeNetwork', { network: 'Testnet' });
```

---

### `signMessage`

Signs a message with a Bitcoin address. Returns a BIP-322 compatible signature.

```typescript
signMessage(address: string, message: string): Promise<{
  signature: string;
  messageHash: string;
  address: string;
}>
```

**Usage:**

```javascript
const result = await btcProvider.signMessage('bc1q...', 'Hello World');
// or
const result = await btcProvider.request('signMessage', {
  address: 'bc1q...',
  message: 'Hello World'
});
```

---

### `signPsbt`

Signs a Partially Signed Bitcoin Transaction (PSBT). **Format: Base64**

```typescript
signPsbt(
  psbtBase64: string,
  params?: SignPsbtParams
): Promise<SignPsbtResponse>
```

**Usage:**

```javascript
// Sign only
const { psbt } = await btcProvider.signPsbt(psbtBase64);

// Sign specific inputs
const { psbt } = await btcProvider.signPsbt(psbtBase64, {
  signInputs: { 'bc1q...': [0, 1] }
});

// Sign and broadcast
const { psbt, txid } = await btcProvider.signPsbt(psbtBase64, {
  broadcast: true
});

// Via request method
const result = await btcProvider.request('signPsbt', {
  psbt: psbtBase64,
  signInputs: { 'bc1q...': [0, 1] },
  broadcast: false
});
```

> **Important:** PSBTs must be in **base64** format. If you have a hex PSBT, convert it to base64 first:
> ```javascript
> const psbtBase64 = Buffer.from(psbtHex, 'hex').toString('base64');
> ```

---

### `sendTransfer`

Sends a Bitcoin transfer.

```typescript
sendTransfer(params: SendTransferParams): Promise<string>  // returns txid
```

**Usage:**

```javascript
const txid = await btcProvider.sendTransfer({
  from: 'bc1q...',
  to: 'bc1q...',
  value: 100000,     // satoshis
  feeRate: 10        // sat/vbyte (optional)
});
// or
const txid = await btcProvider.request('sendTransfer', {
  from: 'bc1q...',
  to: 'bc1q...',
  value: 100000,
  feeRate: 10
});
```

---

## Events

```javascript
// Account changed — receives full WalletAddress objects
btcProvider.on('bitcoin:accountsChanged', (accounts: WalletAddress[]) => {
  console.log('Accounts changed:', accounts);
  // Each account: { address, publicKey, purpose, addressType, network, walletType }
});

// Network changed
btcProvider.on('bitcoin:networkChanged', (network: Network) => {
  console.log('Network changed:', network);
});

// Disconnected
btcProvider.on('bitcoin:disconnect', () => {
  console.log('Wallet disconnected');
});
```
