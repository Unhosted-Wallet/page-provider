// Bitcoin Provider implementing WBIP001 standard
import { EventEmitter } from "events";
import { serializeError } from "eth-rpc-errors";
import BroadcastChannelMessage from "../../../utils/message/broadcastChannelMessage";
import DedupePromise from "../../dedupePromise";
import ReadyPromise from "../../readyPromise";

const BITCOIN_NAMESPACE = "btc" as const;

const log = (event: string, ...args: any[]) => {
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `%c [unhosted bitcoin] (${new Date().toTimeString().substr(0, 8)}) ${event}`,
      "font-weight: bold; background-color: #f7931a; color: white;",
      ...args
    );
  }
};

// WBIP001 Types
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
    amount: number | string; // satoshis
  }[];
  network?: string;
  account?: number;
  feeRate?: number; // sat/vbyte
  // Legacy shape
  from?: string;
  to?: string;
  value?: number | string; // satoshis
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

export class BitcoinProvider extends EventEmitter {
  // Provider identification
  isUnhosted = true;
  isBitcoin = true;
  _isUnhosted = true;

  _isReady = false;
  _isConnected = false;
  _initialized = false;
  _isUnlocked = false;

  _cacheRequestsBeforeReady: any[] = [];
  _cacheEventListenersBeforeReady: [string | symbol, () => any][] = [];

  private _requestId = 0;
  private _requestPromise = new ReadyPromise(2);
  private _dedupePromise = new DedupePromise([]);
  private _bcm: BroadcastChannelMessage;

  private _unwrapJsonRpcResult = <T = any>(response: any): T => {
    if (response && typeof response === "object" && "result" in response) {
      return response.result as T;
    }
    return response as T;
  };

  constructor(channelName: string, { maxListeners = 100 } = {}) {
    super();
    this.setMaxListeners(maxListeners);
    this._bcm = new BroadcastChannelMessage(channelName);
    this.initialize();
  }

  initialize = async () => {
    document.addEventListener(
      "visibilitychange",
      this._requestPromiseCheckVisibility
    );

    this._bcm.connect().on("message", this._handleBackgroundMessage);

    const checkinId = ++this._requestId;
    this._bcm.request({
      namespace: BITCOIN_NAMESPACE,
      jsonrpc: "2.0",
      method: "tabCheckin",
      params: {
        providerType: "bitcoin",
        origin: location.origin,
      },
      id: checkinId,
    });

    this._requestPromise.check(2);

    try {
      const providerState = this._unwrapJsonRpcResult<any>(
        await this.requestInternalMethods({
          method: "getBitcoinProviderState",
        })
      );
      const { isUnlocked, network, accounts }: any = providerState || {};

      if (isUnlocked) {
        this._isUnlocked = true;
      }

      if (accounts && accounts.length > 0) {
        this.emit("bitcoin:accountsChanged", accounts);
      }

      if (network) {
        this.emit("bitcoin:networkChanged", network);
      }
    } catch (error) {
      log("[init error]", error);
    } finally {
      this._initialized = true;
      this._isReady = true;

      if (this._cacheRequestsBeforeReady.length > 0) {
        this._cacheRequestsBeforeReady.forEach(({ data, resolve, reject }) => {
          this.request(data).then(resolve).catch(reject);
        });
        this._cacheRequestsBeforeReady = [];
      }

      if (this._cacheEventListenersBeforeReady.length > 0) {
        this._cacheEventListenersBeforeReady.forEach(([event, handler]) => {
          this.on(event, handler);
        });
        this._cacheEventListenersBeforeReady = [];
      }
      this.emit("_initialized");
    }
  };

  private _requestPromiseCheckVisibility = () => {
    if (document.visibilityState === "visible") {
      this._requestPromise.check(1);
    } else {
      this._requestPromise.uncheck(1);
    }
  };

  private _handleBackgroundMessage = ({ event, data }: any) => {
    log("[push event]", event, data);

    // Handle disconnect events
    if (event === "bitcoin:disconnect" || event === "standard:disconnect") {
      this._isConnected = false;
      log("[disconnected]", "Wallet disconnected from this dApp");
    }

    this.emit(event, data);
  };

  request = async (method: string, params?: any): Promise<any> => {
    // WBIP001 standard: request(method, params)
    // Wrap in JSON-RPC 2.0 format
    const id = ++this._requestId;
    const data = {
      jsonrpc: "2.0",
      method,
      params,
      id,
    };

    if (!this._isReady) {
      const promise = new Promise((resolve, reject) => {
        this._cacheRequestsBeforeReady.push({
          data,
          resolve,
          reject,
        });
      });
      return promise;
    }
    return this._dedupePromise.call(data.method, () => this._request(data));
  };

  _request = async (data: any): Promise<any> => {
    if (!data) {
      throw new Error("Invalid request");
    }

    this._requestPromiseCheckVisibility();

    return this._requestPromise.call(() => {
      log("[request]", JSON.stringify(data, null, 2));

      const requestData = {
        ...data,
        namespace: BITCOIN_NAMESPACE,
      };

      return this._bcm
        .request(requestData)
        .then((res) => {
          log("[request: success]", data.method, res);

          if (res && typeof res === "object" && "jsonrpc" in res) {
            if ("error" in res) {
              const error = res.error;
              throw typeof error === "object"
                ? error
                : new Error(String(error));
            }
            if ("result" in res) return res;
          }
          return res;
        })
        .catch((err) => {
          log("[request: error]", data.method, serializeError(err));
          throw serializeError(err);
        });
    });
  };

  requestInternalMethods = (data: any): Promise<any> => {
    // Add JSON-RPC 2.0 format if not already present
    if (!data.jsonrpc) {
      const id = ++this._requestId;
      data = {
        jsonrpc: "2.0",
        ...data,
        id,
      };
    }
    return this._dedupePromise.call(data.method, () => this._request(data));
  };

  // ========== WBIP001 Methods ==========

  /**
   * Get wallet information (metadata)
   */
  async getInfo(): Promise<{
    name: string;
    version: string;
    icon: string;
    methods: string[];
  }> {
    const result = this._unwrapJsonRpcResult<{
      name: string;
      version: string;
      icon: string;
      methods: string[];
    }>(await this.request("getInfo"));
    return result;
  }

  /**
   * Get Bitcoin addresses for the current account
   */
  async getAddresses(
    params?: ConnectParams
  ): Promise<{ addresses: WalletAddress[] }> {
    const result = this._unwrapJsonRpcResult<{ addresses: WalletAddress[] }>(
      await this.request("getAddresses", params)
    );
    return result;
  }

  /**
   * Get Bitcoin accounts for the current wallet
   */
  async getAccounts(): Promise<WalletAddress[]> {
    const result = this._unwrapJsonRpcResult<WalletAddress[]>(
      await this.request("getAccounts")
    );
    return result;
  }

  /**
   * Get the current Bitcoin account (Xverse Compatibility)
   */
  async wallet_getAccount(): Promise<WalletAddress> {
    const result = this._unwrapJsonRpcResult<WalletAddress>(
      await this.request("wallet_getAccount")
    );
    return result;
  }

  /**
   * Connect the Bitcoin wallet to the current page
   */
  async connect(
    params?: ConnectParams
  ): Promise<{ addresses: WalletAddress[] }> {
    const result = this._unwrapJsonRpcResult<{ addresses: WalletAddress[] }>(
      await this.request("connect", params)
    );
    return result;
  }

  /**
   * Connect the Bitcoin wallet to the current page (Xverse Compatibility)
   */
  async wallet_connect(): Promise<{ addresses: WalletAddress[] }> {
    const result = this._unwrapJsonRpcResult<{ addresses: WalletAddress[] }>(
      await this.request("wallet_connect")
    );
    return result;
  }

  /**
   * Request permissions to the Bitcoin wallet (Xverse Compatibility)
   */
  async wallet_requestPermissions(): Promise<void> {
    await this.request("wallet_requestPermissions");
  }

  /**
   * Disconnect the Bitcoin wallet from the current page
   */
  async disconnect(): Promise<void> {
    await this.request("disconnect");
  }

  /**
   * Sign a message with Bitcoin address
   */
  async signMessage(address: string, message: string): Promise<string> {
    const result = this._unwrapJsonRpcResult<string>(
      await this.request("signMessage", { address, message })
    );
    return result;
  }

  /**
   * Sign a Partially Signed Bitcoin Transaction (PSBT)
   * Follows Xverse/SatsConnect API standard
   * https://docs.xverse.app/sats-connect/bitcoin-methods/signpsbt
   */
  async signPsbt(
    psbtBase64: string,
    params?: SignPsbtParams
  ): Promise<SignPsbtResponse> {
    const result = this._unwrapJsonRpcResult<SignPsbtResponse>(
      await this.request("signPsbt", {
        psbt: psbtBase64,
        ...(params || {}),
      })
    );
    return result;
  }

  /**
   * Send a Bitcoin transfer
   */
  async sendTransfer(
    params: SendTransferParams
  ): Promise<SendTransferResponse> {
    const result = this._unwrapJsonRpcResult<SendTransferResponse>(
      await this.request("sendTransfer", params)
    );
    return result;
  }

  /**
   * Get balance for an address (defaults to current account)
   */
  async getBalance(address?: string): Promise<Balance> {
    const result = this._unwrapJsonRpcResult<Balance>(
      await this.request("getBalance", address ? { address } : undefined)
    );
    return result;
  }

  /**
   * Get current network (Xverse Compatibility)
   */
  async wallet_getNetwork(): Promise<{ bitcoin: { name: Network["type"] } }> {
    const result = this._unwrapJsonRpcResult<{
      bitcoin: { name: Network["type"] };
    }>(await this.request("wallet_getNetwork"));
    return result;
  }

  /**
   * Change network to Mainnet or Testnet (Xverse Compatibility)
   */
  async wallet_changeNetwork(network: "Mainnet" | "Testnet"): Promise<void> {
    await this.request("wallet_changeNetwork", { network });
  }

  // ========== Event Handling ==========

  on = (event: string | symbol, handler: (...args: any[]) => void) => {
    if (!this._isReady) {
      this._cacheEventListenersBeforeReady.push([event, handler]);
      return this;
    }
    return super.on(event, handler);
  };

  off = (event: string | symbol, handler: (...args: any[]) => void) => {
    return super.off(event, handler);
  };

  removeAllListeners = (event?: string | symbol) => {
    return super.removeAllListeners(event);
  };
}
