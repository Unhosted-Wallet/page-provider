import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { BitcoinProvider } from "./bitcoinProvider";
interface BitcoinConnectFeature {
    "bitcoin:connect": {
        version: "1.0.0";
        connect: () => Promise<WalletAccount[]>;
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
        signMessage: (input: {
            account: WalletAccount;
            message: string;
        }) => Promise<{
            signature: string;
        }>;
    };
}
interface BitcoinSignTransactionFeature {
    "bitcoin:signTransaction": {
        version: "1.0.0";
        signTransaction: (input: {
            account: WalletAccount;
            psbt: string | Uint8Array;
        }) => Promise<{
            signedTransaction: Uint8Array;
        }>;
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
type UnhostedBitcoinFeatures = BitcoinConnectFeature & BitcoinSignMessageFeature & BitcoinSignTransactionFeature & BitcoinSignAndSendTransactionFeature & BitcoinSignPsbtFeature & BitcoinDisconnectFeature & StandardDisconnectFeature;
export declare class UnhostedBitcoinWallet implements Wallet {
    #private;
    private provider;
    private _accounts;
    private psbtToBase64;
    private base64ToPsbt;
    constructor(provider: BitcoinProvider);
    get chains(): readonly ["bitcoin:mainnet"];
    get accounts(): WalletAccount[];
    get features(): Readonly<UnhostedBitcoinFeatures>;
    get icon(): `data:image/svg+xml;base64,${string}` | `data:image/webp;base64,${string}` | `data:image/png;base64,${string}` | `data:image/gif;base64,${string}`;
    get name(): "Unhosted Wallet";
    get version(): "1.0.0";
}
export {};
