// Wallet Standard implementation for Unhosted Bitcoin wallet
// https://github.com/ExodusMovement/bitcoin-wallet-standard

import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { BitcoinProvider } from "./bitcoinProvider";
import iconb64 from "../../../iconb64";

const BITCOIN_MAINNET_CHAIN = "bitcoin:mainnet" as const;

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
    }) => Promise<{ signature: string }>;
  };
}

interface BitcoinSignTransactionFeature {
  "bitcoin:signTransaction": {
    version: "1.0.0";
    signTransaction: (input: {
      account: WalletAccount;
      psbt: string | Uint8Array;
    }) => Promise<{ signedTransaction: Uint8Array }>;
  };
}

interface BitcoinSignAndSendTransactionFeature {
  "bitcoin:signAndSendTransaction": {
    version: "1.0.0";
    signAndSendTransaction: (input: {
      account: WalletAccount;
      psbt: string | Uint8Array;
    }) => Promise<{ txId: string }>;
  };
}

interface BitcoinSignPsbtFeature {
  "bitcoin:signPsbt": {
    version: "1.0.0";
    signPsbt: (input: {
      account: WalletAccount;
      psbt: string | Uint8Array;
    }) => Promise<{ signedPsbt: Uint8Array }>;
  };
}

type UnhostedBitcoinFeatures = BitcoinConnectFeature &
  BitcoinSignMessageFeature &
  BitcoinSignTransactionFeature &
  BitcoinSignAndSendTransactionFeature &
  BitcoinSignPsbtFeature &
  BitcoinDisconnectFeature &
  StandardDisconnectFeature;

export class UnhostedBitcoinWallet implements Wallet {
  readonly #version = "1.0.0" as const;
  readonly #name = "Unhosted Wallet" as const;
  readonly #icon = iconb64;
  readonly #chains = [BITCOIN_MAINNET_CHAIN] as const;

  private provider: BitcoinProvider;
  private _accounts: WalletAccount[] = [];

  private psbtToBase64(psbt: string | Uint8Array): string {
    if (typeof psbt === "string") {
      // If it's already a string, check if it's hex and convert to base64
      if (/^[0-9a-fA-F]+$/.test(psbt)) {
        return Buffer.from(psbt, "hex").toString("base64");
      }
      // assume it's already base64
      return psbt;
    }
    return Buffer.from(psbt).toString("base64");
  }

  private base64ToPsbt(base64: string): Uint8Array {
    return Uint8Array.from(Buffer.from(base64, "base64"));
  }

  #features: Readonly<UnhostedBitcoinFeatures> = {
    "bitcoin:connect": {
      version: "1.0.0",
      connect: async () => {
        const result = await this.provider.connect();
        this._accounts = result.addresses.map((addr) => ({
          address: addr.address,
          publicKey: addr.publicKey
            ? new Uint8Array(Buffer.from(addr.publicKey, "hex"))
            : new Uint8Array(),
          chains: [BITCOIN_MAINNET_CHAIN],
          features: [
            "bitcoin:signMessage",
            "bitcoin:signTransaction",
            "bitcoin:signPsbt",
            "bitcoin:signAndSendTransaction",
            "bitcoin:connect",
            "bitcoin:disconnect",
            "standard:disconnect",
          ],
        }));
        return this._accounts;
      },
    },
    "bitcoin:disconnect": {
      version: "1.0.0",
      disconnect: async () => {
        await this.provider.disconnect();
      },
    },
    "standard:disconnect": {
      version: "1.0.0",
      disconnect: async () => {
        await this.provider.disconnect();
      },
    },
    "bitcoin:signMessage": {
      version: "1.0.0",
      signMessage: async ({ account, message }) => {
        const signature = await this.provider.signMessage(
          account.address,
          message
        );
        return { signature };
      },
    },
    "bitcoin:signTransaction": {
      version: "1.0.0",
      signTransaction: async ({ account, psbt }) => {
        const psbtBase64 = this.psbtToBase64(psbt);
        const response = await this.provider.signPsbt(psbtBase64);

        return { signedTransaction: this.base64ToPsbt(response.psbt) };
      },
    },
    "bitcoin:signPsbt": {
      version: "1.0.0",
      signPsbt: async ({ account, psbt }) => {
        const psbtBase64 = this.psbtToBase64(psbt);
        const response = await this.provider.signPsbt(psbtBase64);
        return { signedPsbt: this.base64ToPsbt(response.psbt) };
      },
    },
    "bitcoin:signAndSendTransaction": {
      version: "1.0.0",
      signAndSendTransaction: async ({ account, psbt }) => {
        const psbtBase64 = this.psbtToBase64(psbt);
        const response = await this.provider.signPsbt(psbtBase64, {
          broadcast: true,
        });
        if (!response.txid) {
          throw new Error("Failed to sign and send transaction");
        }
        return { txId: response.txid };
      },
    },
  };

  constructor(provider: BitcoinProvider) {
    this.provider = provider;

    this.provider.on("bitcoin:accountsChanged", (accounts: any[]) => {
      if (accounts && accounts.length > 0) {
        this._accounts = accounts.map((account) => {
          const address =
            typeof account === "string" ? account : account.address;
          const publicKey =
            typeof account === "string"
              ? new Uint8Array()
              : account.publicKey
                ? new Uint8Array(Buffer.from(account.publicKey, "hex"))
                : new Uint8Array();
          return {
            address,
            publicKey,
            chains: [BITCOIN_MAINNET_CHAIN],
            features: [
              "bitcoin:signMessage",
              "bitcoin:signTransaction",
              "bitcoin:signAndSendTransaction",
            ],
          };
        });
      }
    });

    this.provider.on("standard:disconnect", () => {
      this._accounts = [];
    });

    this.provider.on("bitcoin:disconnect", () => {
      this._accounts = [];
    });
  }

  get chains() {
    return this.#chains;
  }

  get accounts() {
    return this._accounts;
  }

  get features() {
    return this.#features;
  }

  get icon():
    | `data:image/svg+xml;base64,${string}`
    | `data:image/webp;base64,${string}`
    | `data:image/png;base64,${string}`
    | `data:image/gif;base64,${string}` {
    return this.#icon;
  }

  get name() {
    return this.#name;
  }

  get version() {
    return this.#version;
  }
}
