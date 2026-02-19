import { ethErrors, serializeError } from "eth-rpc-errors";
import { EventEmitter } from "events";
import DedupePromise from "src/pageProvider/dedupePromise";
import PushEventHandlers from "src/pageProvider/pushEventHandlers";
import ReadyPromise from "src/pageProvider/readyPromise";
import { $, domReadyCall, log } from "src/pageProvider/utils";
import BroadcastChannelMessage from "src/utils/message/broadcastChannelMessage";

const ETHEREUM_NAMESPACE = "evm" as const;

interface StateProvider {
    accounts: string[] | null;
    isConnected: boolean;
    isUnlocked: boolean;
    initialized: boolean;
    isPermanentlyDisconnected: boolean;
  }


export class EthereumProvider extends EventEmitter {
    chainId: string | null = null;
    selectedAddress: string | null = null;
    /**
     * The network ID of the currently connected Ethereum chain.
     * @deprecated
     */
    networkVersion: string | null = null;
    isUnhosted = true;
    isMetaMask = true;
    _isUnhosted = true;
  
    _isReady = false;
    _isConnected = false;
    _initialized = false;
    _isUnlocked = false;
  
    _cacheRequestsBeforeReady: any[] = [];
    _cacheEventListenersBeforeReady: [string | symbol, () => any][] = [];
  
    _state: StateProvider = {
      accounts: null,
      isConnected: false,
      isUnlocked: false,
      initialized: false,
      isPermanentlyDisconnected: false,
    };
  
    _metamask = {
      isUnlocked: () => {
        return new Promise((resolve) => {
          resolve(this._isUnlocked);
        });
      },
    };
  
    private _pushEventHandlers: PushEventHandlers;
    private _requestPromise = new ReadyPromise(2);
    private _dedupePromise = new DedupePromise([]);
    private _bcm: BroadcastChannelMessage;
  
    constructor(channelName: string, { maxListeners = 100 } = {}) {
      super();
      this.setMaxListeners(maxListeners);
      this._bcm = new BroadcastChannelMessage(channelName);
      this.initialize();
      this.shimLegacy();
      this._pushEventHandlers = new PushEventHandlers(this);
    }
  
    initialize = async () => {
      document.addEventListener(
        "visibilitychange",
        this._requestPromiseCheckVisibility
      );
  
      this._bcm.connect().on("message", this._handleBackgroundMessage);
      domReadyCall(() => {
        const origin = location.origin;
        const icon =
          ($('head > link[rel~="icon"]') as HTMLLinkElement)?.href ||
          ($('head > meta[itemprop="image"]') as HTMLMetaElement)?.content;
  
        const name =
          document.title ||
          ($('head > meta[name="title"]') as HTMLMetaElement)?.content ||
          origin;
  
        this._bcm.request({
          namespace: ETHEREUM_NAMESPACE,
          method: "tabCheckin",
          params: { icon, name, origin },
        });
  
        this._requestPromise.check(2);
      });
  
      try {
        const { chainId, accounts, networkVersion, isUnlocked }: any =
          await this.requestInternalMethods({
            method: "getProviderState",
          });
        if (isUnlocked) {
          this._isUnlocked = true;
          this._state.isUnlocked = true;
        }
        this.chainId = chainId;
        this.networkVersion = networkVersion;
        this.emit("connect", { chainId });
        this._pushEventHandlers.chainChanged({
          chain: chainId,
          networkVersion,
        });
  
        this._pushEventHandlers.accountsChanged(accounts);
      } catch {
        //
      } finally {
        this._initialized = true;
        this._state.initialized = true;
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
  
    private _handleBackgroundMessage = ({ event, data }) => {
      log("[push event]", event, data);
      if (this._pushEventHandlers[event]) {
        return this._pushEventHandlers[event](data);
      }
  
      this.emit(event, data);
    };
  
    isConnected = () => {
      return true;
    };
  
    // TODO: support multi request!
    request = async (data) => {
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
  
    _request = async (data) => {
      if (!data) {
        throw ethErrors.rpc.invalidRequest();
      }
  
      this._requestPromiseCheckVisibility();
  
      return this._requestPromise.call(() => {
        if (data.method !== "eth_call") {
          log("[request]", JSON.stringify(data, null, 2));
        }
  
        const requestData = {
          ...data,
          namespace: ETHEREUM_NAMESPACE,
        };

        return this._bcm
          .request(requestData)
          .then((res) => {
            if (data.method !== "eth_call") {
              log("[request: success]", data.method, res);
            }
            return res;
          })
          .catch((err) => {
            if (data.method !== "eth_call") {
              log("[request: error]", data.method, serializeError(err));
            }
            throw serializeError(err);
          });
      });
    };
  
    requestInternalMethods = (data) => {
      return this._dedupePromise.call(data.method, () => this._request(data));
    };
  
    // shim to matamask legacy api
    sendAsync = (payload, callback) => {
      if (Array.isArray(payload)) {
        return Promise.all(
          payload.map(
            (item) =>
              new Promise((resolve) => {
                this.sendAsync(item, (err, res) => {
                  // ignore error
                  resolve(res);
                });
              })
          )
        ).then((result) => callback(null, result));
      }
      const { method, params, ...rest } = payload;
      this.request({ method, params })
        .then((result) => callback(null, { ...rest, method, result }))
        .catch((error) => callback(error, { ...rest, method, error }));
    };
  
    send = (payload, callback?) => {
      if (typeof payload === "string" && (!callback || Array.isArray(callback))) {
        // send(method, params? = [])
        return this.request({
          method: payload,
          params: callback,
        }).then((result) => ({
          id: undefined,
          jsonrpc: "2.0",
          result,
        }));
      }
  
      if (typeof payload === "object" && typeof callback === "function") {
        return this.sendAsync(payload, callback);
      }
  
      let result;
      switch (payload.method) {
        case "eth_accounts":
          result = this.selectedAddress ? [this.selectedAddress] : [];
          break;
  
        case "eth_coinbase":
          result = this.selectedAddress || null;
          break;
  
        default:
          throw new Error("sync method doesnt support");
      }
  
      return {
        id: payload.id,
        jsonrpc: payload.jsonrpc,
        result,
      };
    };
  
    shimLegacy = () => {
      const legacyMethods = [
        ["enable", "eth_requestAccounts"],
        ["net_version", "net_version"],
      ];
  
      for (const [_method, method] of legacyMethods) {
        this[_method] = () => this.request({ method });
      }
    };
  
    on = (event: string | symbol, handler: (...args: any[]) => void) => {
      if (!this._isReady) {
        this._cacheEventListenersBeforeReady.push([event, handler]);
        return this;
      }
      return super.on(event, handler);
    };
  }
