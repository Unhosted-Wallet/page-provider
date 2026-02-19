// Wallet Standard implementation for Unhosted Bitcoin wallet
// https://github.com/ExodusMovement/bitcoin-wallet-standard

import type { Wallet, WalletAccount } from "@wallet-standard/base";
import {
  StandardEvents,
  type StandardEventsFeature,
  type StandardEventsListeners,
  type StandardEventsNames,
  type StandardEventsOnMethod,
} from "@wallet-standard/features";
import { BitcoinProvider } from "./bitcoinProvider";
import iconb64 from "../../../iconb64";

const BITCOIN_MAINNET_CHAIN = "bitcoin:mainnet" as const;
const BITCOIN_TESTNET_CHAIN = "bitcoin:testnet" as const;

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
    signMessage: (
      ...inputs: ReadonlyArray<{
        account: WalletAccount;
        message: Uint8Array;
      }>
    ) => Promise<
      ReadonlyArray<{
        signedMessage: Uint8Array;
        signature: Uint8Array;
      }>
    >;
  };
}

interface BitcoinSignTransactionFeature {
  "bitcoin:signTransaction": {
    version: "1.0.0";
    signTransaction: (
      ...inputs: ReadonlyArray<{
        psbt: Uint8Array;
        inputsToSign: Array<{
          account: WalletAccount;
          signingIndexes: number[];
          sigHash?: string;
        }>;
        chain?: string;
      }>
    ) => Promise<ReadonlyArray<{ signedPsbt: Uint8Array }>>;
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
  StandardEventsFeature &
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
  readonly #chains = [BITCOIN_MAINNET_CHAIN, BITCOIN_TESTNET_CHAIN] as const;
  readonly #listeners: {
    [E in StandardEventsNames]?: StandardEventsListeners[E][];
  } = {};

  private provider: BitcoinProvider;
  private _accounts: WalletAccount[] = [];

  #on: StandardEventsOnMethod = (event, listener) => {
    this.#listeners[event]?.push(listener) || (this.#listeners[event] = [listener]);
    return () => {
      this.#off(event, listener);
    };
  };

  #off<E extends StandardEventsNames>(
    event: E,
    listener: StandardEventsListeners[E]
  ) {
    this.#listeners[event] = this.#listeners[event]?.filter(
      (existingListener) => existingListener !== listener
    );
  }

  #emit<E extends StandardEventsNames>(
    event: E,
    ...args: Parameters<StandardEventsListeners[E]>
  ) {
    this.#listeners[event]?.forEach((listener) => {
      listener.apply(null, args as any);
    });
  }

  private emitAccountsChanged() {
    this.#emit("change", {
      accounts: this.accounts,
    });
  }

  private mapChain(network?: string) {
    return network?.toLowerCase().includes("test")
      ? BITCOIN_TESTNET_CHAIN
      : BITCOIN_MAINNET_CHAIN;
  }

  private mapSignature(signature: string) {
    const value = `${signature || ""}`.trim();
    if (!value) {
      return new Uint8Array();
    }

    if (/^[0-9a-fA-F]+$/.test(value) && value.length % 2 === 0) {
      return Uint8Array.from(Buffer.from(value, "hex"));
    }

    return Uint8Array.from(Buffer.from(value, "base64"));
  }

  private mapToWalletAccount(account: {
    address: string;
    publicKey?: string;
    network?: string;
  }): WalletAccount {
    return {
      address: account.address,
      publicKey:
        account.publicKey && account.publicKey.length > 0
          ? new Uint8Array(Buffer.from(account.publicKey, "hex"))
          : new Uint8Array(),
      chains: [this.mapChain(account.network)],
      features: [
        "bitcoin:signMessage",
        "bitcoin:signTransaction",
        "bitcoin:signPsbt",
        "bitcoin:signAndSendTransaction",
        "bitcoin:connect",
        "bitcoin:disconnect",
        "standard:disconnect",
      ],
    };
  }

  private setAccounts(accounts: WalletAccount[]) {
    this._accounts = accounts;
    this.emitAccountsChanged();
  }

  private clearAccounts() {
    if (this._accounts.length === 0) return;
    this._accounts = [];
    this.emitAccountsChanged();
  }

  private buildSignInputs(
    inputsToSign: Array<{
      account: WalletAccount;
      signingIndexes: number[];
    }>
  ) {
    const signInputs: Record<string, number[]> = {};
    inputsToSign.forEach(({ account, signingIndexes }) => {
      const address = account?.address;
      if (!address) return;
      const existing = signInputs[address] || [];
      signInputs[address] = Array.from(
        new Set([...(existing || []), ...(signingIndexes || [])])
      );
    });
    return signInputs;
  }

  private psbtToBase64(psbt: Uint8Array): string {
    return Buffer.from(psbt).toString("base64");
  }

  private normalizePsbt(psbt: string | Uint8Array): Uint8Array {
    if (typeof psbt !== "string") {
      return psbt;
    }

    const value = psbt.trim();
    if (/^[0-9a-fA-F]+$/.test(value) && value.length % 2 === 0) {
      return Uint8Array.from(Buffer.from(value, "hex"));
    }

    return Uint8Array.from(Buffer.from(value, "base64"));
  }

  private base64ToPsbt(base64: string): Uint8Array {
    return Uint8Array.from(Buffer.from(base64, "base64"));
  }

  #features: Readonly<UnhostedBitcoinFeatures> = {
    [StandardEvents]: {
      version: "1.0.0",
      on: this.#on,
    },
    "bitcoin:connect": {
      version: "1.0.0",
      connect: async (input: BitcoinConnectInput) => {
        const result = await this.provider.connect({
          purposes: input?.purposes || ["payment"],
        });

        const accounts = (result?.addresses || []).map((addr) =>
          this.mapToWalletAccount(addr)
        );

        this.setAccounts(accounts);

        return { accounts: this.accounts };
      },
    },
    "bitcoin:disconnect": {
      version: "1.0.0",
      disconnect: async () => {
        await this.provider.disconnect();
        this.clearAccounts();
      },
    },
    "standard:disconnect": {
      version: "1.0.0",
      disconnect: async () => {
        await this.provider.disconnect();
        this.clearAccounts();
      },
    },
    "bitcoin:signMessage": {
      version: "1.0.0",
      signMessage: async (...inputs) =>
        Promise.all(
          inputs.map(async ({ account, message }) => {
            const messageText = new TextDecoder().decode(message);
            const signature = await this.provider.signMessage(
              account.address,
              messageText
            );
            return {
              signedMessage: Uint8Array.from(message),
              signature: this.mapSignature(signature),
            };
          })
        ),
    },
    "bitcoin:signTransaction": {
      version: "1.0.0",
      signTransaction: async (...inputs) =>
        Promise.all(
          inputs.map(async ({ psbt, inputsToSign }) => {
            const psbtBase64 = this.psbtToBase64(psbt);
            const signInputs = this.buildSignInputs(inputsToSign || []);
            const response = await this.provider.signPsbt(psbtBase64, {
              ...(Object.keys(signInputs).length > 0 ? { signInputs } : {}),
            });

            return { signedPsbt: this.base64ToPsbt(response.psbt) };
          })
        ),
    },
    "bitcoin:signPsbt": {
      version: "1.0.0",
      signPsbt: async ({ account, psbt }) => {
        const psbtBase64 = this.psbtToBase64(this.normalizePsbt(psbt));
        const response = await this.provider.signPsbt(psbtBase64);
        return { signedPsbt: this.base64ToPsbt(response.psbt) };
      },
    },
    "bitcoin:signAndSendTransaction": {
      version: "1.0.0",
      signAndSendTransaction: async ({ account, psbt }) => {
        const psbtBase64 = this.psbtToBase64(this.normalizePsbt(psbt));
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
        this.setAccounts(
          accounts.map((account) => {
            if (typeof account === "string") {
              return this.mapToWalletAccount({ address: account });
            }
            return this.mapToWalletAccount(account);
          })
        );
      } else {
        this.clearAccounts();
      }
    });

    this.provider.on("standard:disconnect", () => {
      this.clearAccounts();
    });

    this.provider.on("bitcoin:disconnect", () => {
      this.clearAccounts();
    });
  }

  get chains() {
    return this.#chains;
  }

  get accounts() {
    return this._accounts.slice();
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
