/// <reference types="node" />
import { EventEmitter } from "events";
export interface WalletAddress {
    address: string;
    publicKey: string;
    purpose: "payment";
    addressType: "p2wpkh";
    network: "Mainnet" | "Testnet";
    walletType: "software" | "ledger";
}
export interface Balance {
    confirmed: number;
    unconfirmed: number;
    total: number;
}
export interface Network {
    type: "Mainnet" | "Testnet";
}
export interface SendTransferParams {
    recipients?: {
        address: string;
        amount: number | string;
    }[];
    network?: string;
    account?: number;
    feeRate?: number;
    from?: string;
    to?: string;
    value?: number | string;
}
export interface SendTransferResponse {
    txid: string;
}
export interface ConnectParams {
    purposes?: ReadonlyArray<"payment" | "ordinals">;
    message?: string;
}
export interface SignPsbtParams {
    signInputs?: Record<string, number[]>;
    broadcast?: boolean;
}
export interface SignPsbtResponse {
    psbt: string;
    txid?: string;
}
export declare class BitcoinProvider extends EventEmitter {
    isUnhosted: boolean;
    isBitcoin: boolean;
    _isUnhosted: boolean;
    _isReady: boolean;
    _isConnected: boolean;
    _initialized: boolean;
    _isUnlocked: boolean;
    _cacheRequestsBeforeReady: any[];
    _cacheEventListenersBeforeReady: [string | symbol, () => any][];
    private _requestId;
    private _requestPromise;
    private _dedupePromise;
    private _bcm;
    private _unwrapJsonRpcResult;
    constructor(channelName: string, { maxListeners }?: {
        maxListeners?: number | undefined;
    });
    initialize: () => Promise<void>;
    private _requestPromiseCheckVisibility;
    private _handleBackgroundMessage;
    request: (method: string, params?: any) => Promise<any>;
    _request: (data: any) => Promise<any>;
    requestInternalMethods: (data: any) => Promise<any>;
    /**
     * Get wallet information (metadata)
     */
    getInfo(): Promise<{
        name: string;
        version: string;
        icon: string;
        methods: string[];
    }>;
    /**
     * Get Bitcoin addresses for the current account
     */
    getAddresses(params?: ConnectParams): Promise<{
        addresses: WalletAddress[];
    }>;
    /**
     * Get Bitcoin accounts for the current wallet
     */
    getAccounts(): Promise<WalletAddress[]>;
    /**
     * Get the current Bitcoin account (Xverse Compatibility)
     */
    wallet_getAccount(): Promise<WalletAddress>;
    /**
     * Connect the Bitcoin wallet to the current page
     */
    connect(params?: ConnectParams): Promise<{
        addresses: WalletAddress[];
    }>;
    /**
     * Connect the Bitcoin wallet to the current page (Xverse Compatibility)
     */
    wallet_connect(): Promise<{
        addresses: WalletAddress[];
    }>;
    /**
     * Request permissions to the Bitcoin wallet (Xverse Compatibility)
     */
    wallet_requestPermissions(): Promise<void>;
    /**
     * Disconnect the Bitcoin wallet from the current page
     */
    disconnect(): Promise<void>;
    /**
     * Sign a message with Bitcoin address
     */
    signMessage(address: string, message: string): Promise<string>;
    /**
     * Sign a Partially Signed Bitcoin Transaction (PSBT)
     * Follows Xverse/SatsConnect API standard
     * https://docs.xverse.app/sats-connect/bitcoin-methods/signpsbt
     */
    signPsbt(psbtBase64: string, params?: SignPsbtParams): Promise<SignPsbtResponse>;
    /**
     * Send a Bitcoin transfer
     */
    sendTransfer(params: SendTransferParams): Promise<SendTransferResponse>;
    /**
     * Get balance for an address (defaults to current account)
     */
    getBalance(address?: string): Promise<Balance>;
    /**
     * Get current network (Xverse Compatibility)
     */
    wallet_getNetwork(): Promise<{
        bitcoin: {
            name: Network["type"];
        };
    }>;
    /**
     * Change network to Mainnet or Testnet (Xverse Compatibility)
     */
    wallet_changeNetwork(network: "Mainnet" | "Testnet"): Promise<void>;
    on: (event: string | symbol, handler: (...args: any[]) => void) => this;
    off: (event: string | symbol, handler: (...args: any[]) => void) => this;
    removeAllListeners: (event?: string | symbol) => this;
}
