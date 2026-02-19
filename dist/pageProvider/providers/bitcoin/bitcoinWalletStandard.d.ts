import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { type StandardEventsFeature } from "@wallet-standard/features";
import { BitcoinProvider } from "./bitcoinProvider";
type BitcoinConnectInput = {
    purposes: ReadonlyArray<"payment" | "ordinals">;
};
type BitcoinConnectOutput = {
    accounts: ReadonlyArray<WalletAccount>;
};
interface BitcoinConnectFeature {
    "bitcoin:connect": {
        version: "1.0.0";
        connect: (input: BitcoinConnectInput) => Promise<BitcoinConnectOutput>;
    };
}
interface BitcoinDisconnectFeature {
    "bitcoin:disconnect": {
        version: "1.0.0";
        disconnect: () => Promise<void>;
    };
}
interface StandardDisconnectFeature {
    "standard:disconnect": {
        version: "1.0.0";
        disconnect: () => Promise<void>;
    };
}
interface BitcoinSignMessageFeature {
    "bitcoin:signMessage": {
        version: "1.0.0";
        signMessage: (...inputs: ReadonlyArray<{
            account: WalletAccount;
            message: Uint8Array;
        }>) => Promise<ReadonlyArray<{
            signedMessage: Uint8Array;
            signature: Uint8Array;
        }>>;
    };
}
interface BitcoinSignTransactionFeature {
    "bitcoin:signTransaction": {
        version: "1.0.0";
        signTransaction: (...inputs: ReadonlyArray<{
            psbt: Uint8Array;
            inputsToSign: Array<{
                account: WalletAccount;
                signingIndexes: number[];
                sigHash?: string;
            }>;
            chain?: string;
        }>) => Promise<ReadonlyArray<{
            signedPsbt: Uint8Array;
        }>>;
    };
}
interface BitcoinSignAndSendTransactionFeature {
    "bitcoin:signAndSendTransaction": {
        version: "1.0.0";
        signAndSendTransaction: (input: {
            account: WalletAccount;
            psbt: string | Uint8Array;
        }) => Promise<{
            txId: string;
        }>;
    };
}
interface BitcoinSignPsbtFeature {
    "bitcoin:signPsbt": {
        version: "1.0.0";
        signPsbt: (input: {
            account: WalletAccount;
            psbt: string | Uint8Array;
        }) => Promise<{
            signedPsbt: Uint8Array;
        }>;
    };
}
type UnhostedBitcoinFeatures = BitcoinConnectFeature & StandardEventsFeature & BitcoinSignMessageFeature & BitcoinSignTransactionFeature & BitcoinSignAndSendTransactionFeature & BitcoinSignPsbtFeature & BitcoinDisconnectFeature & StandardDisconnectFeature;
export declare class UnhostedBitcoinWallet implements Wallet {
    #private;
    private provider;
    private _accounts;
    private emitAccountsChanged;
    private mapChain;
    private mapSignature;
    private mapToWalletAccount;
    private setAccounts;
    private clearAccounts;
    private buildSignInputs;
    private psbtToBase64;
    private normalizePsbt;
    private base64ToPsbt;
    constructor(provider: BitcoinProvider);
    get chains(): readonly ["bitcoin:mainnet", "bitcoin:testnet"];
    get accounts(): WalletAccount[];
    get features(): Readonly<UnhostedBitcoinFeatures>;
    get icon(): `data:image/svg+xml;base64,${string}` | `data:image/webp;base64,${string}` | `data:image/png;base64,${string}` | `data:image/gif;base64,${string}`;
    get name(): "Unhosted Wallet";
    get version(): "1.0.0";
}
export {};
