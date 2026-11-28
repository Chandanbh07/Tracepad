const shell = document.querySelector("#shell");
const status = document.querySelector("#boot-status");

try {
  const terminal = new Terminal({
    cursorBlink: true,
    fontSize: 14,
    theme: { background: "#11121b", foreground: "#ece6ff", cursor: "#c3a5ff" },
  });
  status.remove();
  terminal.open(shell);
  new ResizeObserver(() => {
    terminal.resize(Math.max(20, Math.floor(shell.clientWidth / 8.5)),
      Math.max(2, Math.floor(shell.clientHeight / 17)));
  }).observe(shell);
  terminal.writeln("Booting Buildroot Linux…");
  const vm = new V86({
    wasm_path: "/terminal-assets/v86.wasm",
    bios: { url: "/terminal-assets/seabios.bin" },
    vga_bios: { url: "/terminal-assets/vgabios.bin" },
    bzimage: { url: "/terminal-assets/buildroot.bin", async: false },
    filesystem: {},
    cmdline: "tsc=reliable mitigations=off random.trust_cpu=on",
    autostart: true,
    disable_keyboard: true,
  });
  let ready = false;
  let prompt = "";
  const bootTimeout = setTimeout(() => {
    if (!ready) terminal.writeln("\r\nLinux is taking longer than expected to start. You can also open the VM in a new tab.");
  }, 45000);
  vm.add_listener("serial0-output-byte", (byte) => {
    terminal.write(Uint8Array.of(byte));
    if (ready) return;
    prompt = (prompt + String.fromCharCode(byte)).slice(-16);
    if (!prompt.endsWith("~% ")) return;
    ready = true;
    clearTimeout(bootTimeout);
    vm.serial0_send("export PS1='root@tracepad:\\w# '; clear\n");
  });
  terminal.onData((data) => {
    if (ready) vm.serial0_send(data);
  });
} catch {
  shell.textContent = "The embedded Linux shell could not load. Use Open in new tab to start the VM.";
}
