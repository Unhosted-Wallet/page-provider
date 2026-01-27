import { BitcoinProvider } from "./pageProvider/providers/bitcoin/bitcoinProvider";
import { EthereumProvider } from "./pageProvider/providers/ethereum/ethereumProvider";
export interface Interceptor {
    onRequest?: (data: any) => any;
    onResponse?: (res: any, data: any) => any;
}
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
export {};
