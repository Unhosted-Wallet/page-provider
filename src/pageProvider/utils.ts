const domReadyCall = (callback) => {
  if (document.readyState === "loading") {
    const domContentLoadedHandler = () => {
      callback();
      document.removeEventListener("DOMContentLoaded", domContentLoadedHandler);
    };
    document.addEventListener("DOMContentLoaded", domContentLoadedHandler);
  } else {
    callback();
  }
};

const $ = document.querySelector.bind(document);

const log = (event, ...args) => {
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `%c [unhosted] (${new Date().toTimeString().substr(0, 8)}) ${event}`,
      "font-weight: bold; background-color: #7d6ef9; color: white;",
      ...args
    );
  }
};

export { domReadyCall, $, log };
