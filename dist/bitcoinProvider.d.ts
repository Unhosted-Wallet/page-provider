/// <reference types="node" />
import { EventEmitter } from "events";
export interface WalletAddress {
    address: string;
    publicKey?: string;
    purpose?: string;
}
export interface Balance {
    confirmed: number;
    unconfirmed: number;
    total: number;
}
export interface Network {
    type: 'livenet' | 'testnet';
}
export interface SendTransferParams {
    from: string;
    to: string;
    value: number;
    feeRate?: number;
}
export interface SignPsbtOptions {
    signInputs?: number[];
    broadcast?: boolean;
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
    getAddresses(): Promise<{
        addresses: WalletAddress[];
    }>;
    /**
     * Get Bitcoin accounts for the current wallet
    */
    getAccounts(): Promise<WalletAddress[]>;
    /**
     * Connect the Bitcoin wallet to the current page
     */
    connect(): Promise<{
        addresses: WalletAddress[];
    }>;
    /**
    * Connect the Bitcoin wallet to the current page (Xverse Compatibility)
    */
    wallet_connect(): Promise<{
        addresses: WalletAddress[];
    }>;
    /**
     * Sign a message with Bitcoin address
     */
    signMessage(address: string, message: string): Promise<string>;
    /**
     * Sign a Partially Signed Bitcoin Transaction (PSBT)
     */
    signPsbt(psbtBase64: string, options?: SignPsbtOptions): Promise<string>;
    /**
     * Send a Bitcoin transfer
     */
    sendTransfer(params: SendTransferParams): Promise<string>;
    /**
     * Get balance for an address (defaults to current account)
     */
    getBalance(address?: string): Promise<Balance>;
    /**
     * Get current network (livenet/testnet)
     */
    getNetwork(): Promise<Network>;
    /**
     * Switch network (Phase 1: not supported, Phase 2: implement)
     */
    switchNetwork(network: 'livenet' | 'testnet'): Promise<void>;
    on: (event: string | symbol, handler: (...args: any[]) => void) => this;
    off: (event: string | symbol, handler: (...args: any[]) => void) => this;
    removeAllListeners: (event?: string | symbol) => this;
}
