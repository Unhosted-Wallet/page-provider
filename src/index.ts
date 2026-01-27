// this script is injected into webpage's context
import iconb64 from "./iconb64";
import { switchChainNotice } from "./pageProvider/interceptors/switchChain";
import { switchWalletNotice } from "./pageProvider/interceptors/switchWallet";
import { log } from "./pageProvider/utils";
import { patchProvider } from "./utils/metamask";
import { BitcoinProvider } from "./pageProvider/providers/bitcoin/bitcoinProvider";
import { UnhostedBitcoinWallet } from "./pageProvider/providers/bitcoin/bitcoinWalletStandard";
import { registerWallet } from "@wallet-standard/wallet";
import { EthereumProvider } from "./pageProvider/providers/ethereum/ethereumProvider";

declare const __unhosted__channelName;
declare const __unhosted__isDefaultWallet;
declare const __unhosted__uuid;
declare const __unhosted__isOpera;


let channelName =
  typeof __unhosted__channelName !== "undefined" ? __unhosted__channelName : "";
let isDefaultWallet =
  typeof __unhosted__isDefaultWallet !== "undefined"
    ? __unhosted__isDefaultWallet
    : false;
let isOpera =
  typeof __unhosted__isOpera !== "undefined" ? __unhosted__isOpera : false;
let uuid = typeof __unhosted__uuid !== "undefined" ? __unhosted__uuid : "";

const getParams = () => {
  if (localStorage.getItem("unhosted:channelName")) {
    channelName = localStorage.getItem("unhosted:channelName") as string;
    localStorage.removeItem("unhosted:channelName");
  }
  if (localStorage.getItem("unhosted:isDefaultWallet")) {
    isDefaultWallet =
      localStorage.getItem("unhosted:isDefaultWallet") === "true";
    localStorage.removeItem("unhosted:isDefaultWallet");
  }
  if (localStorage.getItem("unhosted:uuid")) {
    uuid = localStorage.getItem("unhosted:uuid") as string;
    localStorage.removeItem("unhosted:uuid");
  }
  if (localStorage.getItem("unhosted:isOpera")) {
    isOpera = localStorage.getItem("unhosted:isOpera") === "true";
    localStorage.removeItem("unhosted:isOpera");
  }
};
getParams();

export interface Interceptor {
  onRequest?: (data: any) => any;
  onResponse?: (res: any, data: any) => any;
}

interface StateProvider {
  accounts: string[] | null;
  isConnected: boolean;
  isUnlocked: boolean;
  initialized: boolean;
  isPermanentlyDisconnected: boolean;
}

interface EIP6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}
interface EIP6963ProviderDetail {
  info: EIP6963ProviderInfo;
  provider: EthereumProvider;
}

interface EIP6963AnnounceProviderEvent extends CustomEvent {
  type: "eip6963:announceProvider";
  detail: EIP6963ProviderDetail;
}

interface EIP6963RequestProviderEvent extends Event {
  type: "eip6963:requestProvider";
}


// WBIP004 types for Bitcoin provider registration 
// https://docs.xverse.app/sats-connect/wallet-providers

interface BTCProviderInfo {
  id: string;
  name: string;
  icon: string;
  webUrl?: string;
  chromeWebStoreUrl?: string;
  methods: string[];
}

declare global {
  interface Window {
    ethereum: EthereumProvider;
    web3: any;
    unhosted: {
      ethereum: EthereumProvider;
      bitcoin: BitcoinProvider;
    };
    BitcoinProvider: BitcoinProvider;
    btc: BitcoinProvider;
    btc_providers?: BTCProviderInfo[];
    unhostedWalletRouter: {
      unhostedProvider: EthereumProvider;
      lastInjectedProvider?: EthereumProvider;
      currentProvider: EthereumProvider;
      providers: EthereumProvider[];
      setDefaultProvider: (unhostedAsDefault: boolean) => void;
      addProvider: (provider: EthereumProvider) => void;
    };
  }
}

const provider = new EthereumProvider(channelName);
patchProvider(provider);
const unhostedProvider = new Proxy(provider, {
  deleteProperty: (target, prop) => {
    if (
      typeof prop === "string" &&
      ["on", "isUnhosted", "isMetaMask", "_isUnhosted"].includes(prop)
    ) {
      // @ts-ignore
      delete target[prop];
    }
    return true;
  },
});
const bitcoinProvider = new BitcoinProvider(channelName);
const BITCOIN_PROVIDER_ID = 'unhosted.bitcoin';


const requestHasOtherProvider = () => {
  return provider.requestInternalMethods({
    method: "hasOtherProvider",
    params: [],
  });
};

const requestIsDefaultWallet = () => {
  return provider.requestInternalMethods({
    method: "isDefaultWallet",
    params: [],
  }) as Promise<boolean>;
};

const initOperaProvider = () => {
  window.ethereum = unhostedProvider;
  unhostedProvider._isReady = true;
  window.unhosted = {
    ethereum: unhostedProvider,
    bitcoin: bitcoinProvider,
  };

  patchProvider(unhostedProvider);
  unhostedProvider.on("unhosted:chainChanged", switchChainNotice);
};

const initProvider = () => {
  unhostedProvider._isReady = true;
  bitcoinProvider._isReady = true;
  unhostedProvider.on("defaultWalletChanged", switchWalletNotice);
  patchProvider(unhostedProvider);
  if (window.ethereum) {
    requestHasOtherProvider();
  }
  if (!window.web3) {
    window.web3 = {
      currentProvider: unhostedProvider,
    };
  }
  const descriptor = Object.getOwnPropertyDescriptor(window, "ethereum");
  const canDefine = !descriptor || descriptor.configurable;
  if (canDefine) {
    try {
      Object.defineProperties(window, {
        unhosted: {
          value: {
            ethereum: unhostedProvider,
            bitcoin: bitcoinProvider,
          },
          configurable: false,
          writable: false,
        },
        ethereum: {
          get() {
            return window.unhostedWalletRouter.currentProvider;
          },
          set(newProvider) {
            window.unhostedWalletRouter.addProvider(newProvider);
          },
          configurable: false,
        },
        unhostedWalletRouter: {
          value: {
            unhostedProvider,
            lastInjectedProvider: window.ethereum,
            currentProvider: unhostedProvider,
            providers: [
              unhostedProvider,
              ...(window.ethereum ? [window.ethereum] : []),
            ],
            setDefaultProvider(unhostedAsDefault: boolean) {
              if (unhostedAsDefault) {
                window.unhostedWalletRouter.currentProvider = window.unhosted.ethereum;
              } else {
                const nonDefaultProvider =
                  window.unhostedWalletRouter.lastInjectedProvider ??
                  window.ethereum;
                window.unhostedWalletRouter.currentProvider =
                  nonDefaultProvider;
              }
            },
            addProvider(provider) {
              if (!window.unhostedWalletRouter.providers.includes(provider)) {
                window.unhostedWalletRouter.providers.push(provider);
              }
              if (unhostedProvider !== provider) {
                requestHasOtherProvider();
                window.unhostedWalletRouter.lastInjectedProvider = provider;
              }
            },
          },
          configurable: false,
          writable: false,
        },
      });
    } catch (e) {
      // think that defineProperty failed means there is any other wallet
      requestHasOtherProvider();
      console.error(e);
      window.ethereum = unhostedProvider;
      window.unhosted = {
        ethereum: unhostedProvider,
        bitcoin: bitcoinProvider,
      };
    }
  } else {
    window.ethereum = unhostedProvider;
    window.unhosted = {
      ethereum: unhostedProvider,
      bitcoin: bitcoinProvider,
    };
  }
};

if (isOpera) {
  initOperaProvider();
} else {
  initProvider();
}

requestIsDefaultWallet().then((unhostedAsDefault) => {
  window.unhostedWalletRouter?.setDefaultProvider(unhostedAsDefault);
  if (unhostedAsDefault) {
    window.ethereum = unhostedProvider;
    unhostedProvider.on("unhosted:chainChanged", switchChainNotice);
  }
});

const announceEip6963Provider = (provider: EthereumProvider) => {
  const info: EIP6963ProviderInfo = {
    uuid: uuid,
    name: "Unhosted Wallet",
    icon: iconb64,
    rdns: "com.unhosted.wallet",
  };

  window.dispatchEvent(
    new CustomEvent("eip6963:announceProvider", {
      detail: Object.freeze({ info, provider }),
    })
  );
};

const registerBitcoinWalletStandard = () => {
  const unhostedBitcoinWalletStandard = new UnhostedBitcoinWallet(bitcoinProvider);
  try {
    registerWallet(unhostedBitcoinWalletStandard);

    // Also push to deprecated navigator.wallets for easier testing/compatibility
    try {
      ((window as any).navigator.wallets ||= []).push(({ register }) =>
        register(unhostedBitcoinWalletStandard)
      );
    } catch (e) {
      console.error('Could not push to navigator.wallets', e);
    }

    log('[Wallet Standard] Bitcoin wallet registered successfully');
  } catch (error) {
    log('[Wallet Standard] Registration error:', error);
  }
};

const announceBitcoinProvider = (provider: BitcoinProvider) => {
  window.BitcoinProvider = provider;
  window.btc = provider;

  if (!window.btc_providers) window.btc_providers = [];

  const existingProvider = window.btc_providers.find(p => p.id === BITCOIN_PROVIDER_ID);
  if (existingProvider) {
    return;
  }

  const providerInfo: BTCProviderInfo = {
    id: BITCOIN_PROVIDER_ID,
    name: 'Unhosted Wallet: Bitcoin',
    icon: iconb64,
    webUrl: 'https://unhosted.io',
    methods: [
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
      'wallet_changeNetwork',
    ]
  };

  window.btc_providers.push(providerInfo);


  registerBitcoinWalletStandard();
};


// ----------------------------- Announce Ethereum Provider -----------------------------

window.addEventListener<any>(
  "eip6963:requestProvider",
  (event: EIP6963RequestProviderEvent) => {
    announceEip6963Provider(unhostedProvider);
  }
);

announceEip6963Provider(unhostedProvider);
announceBitcoinProvider(bitcoinProvider);

window.dispatchEvent(new Event("ethereum#initialized"));
