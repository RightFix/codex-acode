import plugin from '../plugin.json';
import { CodexInstaller, getExecutor, selectInstallCommand, PATH_EXPORT_COMMAND, buildVersionCommand, buildDiagnosticsCommand, type InstallMode } from './installer';
import { InstallPageUI, type PageLike, type ActionStackLike } from './ui/installPage';
import { buildRunCommand } from './runtime';
import {
  createSettingsList,
  getEnvironmentLines,
  saveSetting,
  type PluginContext,
  type PluginSettings,
} from './settings';

interface AcodeAlert {
  (title: string, message: string): void;
}

interface AcodeConfirm {
  (title: string, message: string): Promise<boolean>;
}

interface AcodeSelect {
  (title: string, options: string[]): Promise<string | null>;
}

interface Terminal {
  id: string;
}

interface TerminalModule {
  create(options: { name: string }): Promise<Terminal>;
  write(id: string, content: string): Promise<void>;
  close?(id: string): Promise<void>;
}

interface AcodeCommand {
  name: string;
  description: string;
  exec: (view?: unknown, args?: unknown) => void | Promise<void>;
}

interface CommandApi {
  add: (cmd: AcodeCommand) => void;
  remove: (name: string) => void;
}

interface CommandsModule {
  addCommand?: (cmd: AcodeCommand) => void;
  removeCommand?: (name: string) => void;
  registry?: {
    add: (cmd: AcodeCommand) => void;
    remove: (name: string) => void;
  };
}

interface EditorManager {
  isCodeMirror: boolean;
  activeFile?: { path?: string; filename?: string } | null;
  editor?: {
    commands?: {
      addCommand?: (cmd: AcodeCommand) => void;
      removeCommand?: (name: string) => void;
    };
  };
}

interface AcodeModule {
  require: (module: string) => unknown;
  addCommand?: (cmd: AcodeCommand) => void;
  removeCommand?: (name: string) => void;
  addIcon?: (name: string, src: string) => void;
  toast?: Toast;
  setPluginInit: (
    id: string,
    initFn: (baseUrl: string, $page: unknown, ctx: { cacheFileUrl: string; cacheFile: unknown; firstInit: boolean; ctx?: PluginContext | null }) => Promise<void>,
    settings?: PluginSettings,
  ) => void;
  setPluginUnmount: (id: string, unmountFn: () => void) => void;
}

interface Toast {
  (message: string, duration?: number): void;
}

let toast: Toast | undefined;
let acode: AcodeModule;
let editorManager: EditorManager;
let alert: AcodeAlert;
let confirm: AcodeConfirm;
let select: AcodeSelect;
let terminal: TerminalModule;
let pluginContext: PluginContext | null = null;

class CodexPlugin {
  private sideBtn: { show: () => void; hide: () => void } | null = null;
  private autoInstalled = false;
  private commandApi: CommandApi | null = null;
  private registeredCommands: AcodeCommand[] = [];
  private installer = new CodexInstaller();
  private installPage: InstallPageUI | null = null;
  private providedPage: PageLike | null = null;
  private installMode: InstallMode = 'install';
  private installing = false;

  async init(
    firstInit = false,
    page: PageLike | null = null,
    ctx: PluginContext | null = null,
  ): Promise<void> {
    const win = window as Window & { acode?: AcodeModule; editorManager?: EditorManager };
    acode = win.acode as AcodeModule;
    editorManager = win.editorManager as EditorManager;
    this.providedPage = page;
    pluginContext = ctx;

    alert = acode.require('alert') as AcodeAlert;
    confirm = acode.require('confirm') as AcodeConfirm;
    select = acode.require('select') as AcodeSelect;
    terminal = acode.require('terminal') as TerminalModule;
    try {
      toast = acode.require('toast') as Toast | undefined;
    } catch {
      toast = undefined;
    }

    this.registerCommands();
    this.installPage = this.createInstallPage();
    this.setupSideButton();
    await this.ensureTerminalEnvironment();

    if (firstInit) void this.autoInstall();
  }

  private async ensureTerminalEnvironment(): Promise<void> {
    try {
      const native = (globalThis as unknown as {
        Terminal?: { isInstalled?: () => Promise<boolean> };
      }).Terminal;
      if (native?.isInstalled && await native.isInstalled()) return;
      const term = await terminal.create({ name: 'Codex Environment' });
      if (terminal.close) await terminal.close(term.id);
    } catch (e) {
      console.warn('Codex: terminal environment check failed', e);
    }
  }

  private getDirectory(filePath: string): string | null {
    const parts = filePath.split('/');
    parts.pop();
    const newPath = parts.join('/') || '/';
    if (newPath.includes('files/alpine/home')) {
      return newPath.split('files/alpine/home')[1] || '';
    }
    return `../sdcard${newPath.split('storage/emulated/0')[1] || ''}`;
  }

  private getProjectDir(): string | null {
    const file = editorManager.activeFile as { path?: string; uri?: string; location?: string } | null;
    const filePath = file?.path ?? file?.uri ?? file?.location ?? '';
    return filePath ? this.getDirectory(filePath) : null;
  }

  private createPage(title: string, fallbackId: string): PageLike | null {
    try {
      const factory = acode.require('page') as ((name: string) => PageLike) | undefined;
      if (typeof factory === 'function') {
        const page = factory(title);
        try { document.body.appendChild(page as unknown as Node); } catch { /* connected */ }
        return page;
      }
    } catch { /* unavailable */ }
    try {
      const root = document.createElement('div');
      root.dataset.codexPage = fallbackId;
      root.style.cssText = 'position:fixed;inset:0;z-index:99998;display:none;background:var(--background-color,#1a1d21);flex-direction:column;';
      document.body.appendChild(root);
      return {
        body: root,
        show: () => { root.style.display = 'flex'; },
        hide: () => { root.style.display = 'none'; },
        setTitle: () => undefined,
      };
    } catch {
      return null;
    }
  }

  private getActionStack(): ActionStackLike | null {
    try {
      const stack = acode.require('actionStack') as ActionStackLike | undefined;
      return stack && typeof stack.push === 'function' ? stack : null;
    } catch {
      return null;
    }
  }

  private setupSideButton(): void {
    const SideButton = acode.require('sideButton') as (options: {
      text: string;
      icon: string;
      onclick: () => void | Promise<void>;
      backgroundColor?: string;
      textColor?: string;
    }) => { show: () => void; hide: () => void };

    try {
      if (typeof acode.addIcon === 'function') {
        acode.addIcon('codex-icon', 'https://openai.com/favicon.ico');
      }
    } catch { /* optional */ }

    this.sideBtn = SideButton({
      text: 'Codex',
      icon: 'codex-icon',
      onclick: () => this.openCodex(),
      backgroundColor: '#10a37f',
      textColor: '#fff',
    });
    this.sideBtn.show();
  }

  private createInstallPage(): InstallPageUI | null {
    const page = this.providedPage ?? this.createPage('Install Codex', 'installer');
    if (!page) return null;
    return new InstallPageUI(page, this.getActionStack(), {
      onCancel: () => this.installer.cancel(),
      onBack: async () => {
        if (!this.installer.isRunning()) {
          this.installPage?.hide();
          return;
        }
        let confirmed = false;
        try {
          confirmed = await confirm('Cancel installation?', 'The operation will stop.');
        } catch { /* cancelled */ }
        if (confirmed) {
          await this.installer.cancel();
          this.installPage?.hide();
        }
      },
      onClose: () => this.installPage?.hide(),
      onLaunch: async () => {
        this.installPage?.hide();
        await this.openCodex();
      },
      onRetry: () => this.runInstaller(this.installMode),
    });
  }

  private getCommands(): CommandApi | null {
    if (this.commandApi) return this.commandApi;
    try {
      const cmds = acode.require('commands') as CommandsModule | null | undefined;
      if (cmds && typeof cmds.addCommand === 'function' && typeof cmds.removeCommand === 'function') {
        this.commandApi = { add: (cmd) => cmds.addCommand!(cmd), remove: (name) => cmds.removeCommand!(name) };
        return this.commandApi;
      }
      if (cmds?.registry && typeof cmds.registry.add === 'function') {
        this.commandApi = { add: (cmd) => cmds.registry!.add(cmd), remove: (name) => cmds.registry!.remove(name) };
        return this.commandApi;
      }
    } catch { /* fallback */ }
    try {
      if (typeof acode.addCommand === 'function' && typeof acode.removeCommand === 'function') {
        this.commandApi = { add: (cmd) => acode.addCommand!(cmd), remove: (name) => acode.removeCommand!(name) };
        return this.commandApi;
      }
    } catch { /* fallback */ }
    const editorCommands = editorManager.editor?.commands;
    if (editorCommands?.addCommand && editorCommands.removeCommand) {
      this.commandApi = {
        add: (cmd) => editorCommands.addCommand!(cmd),
        remove: (name) => editorCommands.removeCommand!(name),
      };
      return this.commandApi;
    }
    return null;
  }

  registerCommands(): void {
    const commands = this.getCommands();
    if (!commands) return;
    this.registeredCommands = [
      { name: 'codex-open', description: 'Codex: Open', exec: () => this.openCodex() },
      { name: 'codex-status', description: 'Codex: Auth Status', exec: () => this.runStatus() },
      { name: 'codex-diagnose', description: 'Codex: Diagnose Install', exec: () => this.runDiagnostics() },
      { name: 'codex-install', description: 'Codex: Install', exec: () => this.installCodex() },
      { name: 'codex-version', description: 'Codex: Check Version', exec: () => this.checkVersion() },
      { name: 'codex-update', description: 'Codex: Update', exec: () => this.updateCodex() },
      { name: 'codex-uninstall', description: 'Codex: Uninstall', exec: () => this.uninstallCodex() },
      { name: 'codex-menu', description: 'Codex: Show Menu', exec: () => this.showMenu() },
    ];
    try {
      this.registeredCommands.forEach((cmd) => commands.add(cmd));
    } catch (e) {
      console.error('Codex: command registration failed', e);
    }
  }

  private async autoInstall(): Promise<void> {
    if (this.autoInstalled) return;
    this.autoInstalled = true;
    try {
      if (await this.installer.getInstalledVersion().catch(() => null)) return;
      const confirmed = await confirm('Welcome!', 'Codex is not installed. Install it now with npm?');
      if (!confirmed) {
        toast?.('Codex install skipped. Use Codex: Install anytime.');
        return;
      }
      await this.showInstaller('install');
    } catch {
      toast?.('Auto-install failed. Use Codex: Install manually.');
    }
  }

  async showMenu(): Promise<void> {
    const options = ['Open Codex', 'Auth Status', 'Diagnose install', 'Check version', 'Install', 'Update', 'Uninstall'];
    try {
      const action = await select('Codex Menu', options);
      if (!action) return;
      switch (action) {
        case 'Open Codex': await this.openCodex(); break;
        case 'Auth Status': await this.runStatus(); break;
        case 'Diagnose install': await this.runDiagnostics(); break;
        case 'Check version': await this.checkVersion(); break;
        case 'Install': await this.installCodex(); break;
        case 'Update': await this.updateCodex(); break;
        case 'Uninstall': await this.uninstallCodex(); break;
      }
    } catch { /* cancelled */ }
  }

  async installCodex(): Promise<void> {
    try {
      const confirmed = await confirm('Install Codex?', 'This installs Alpine dependencies and the @openai/codex npm package. Requires internet.');
      if (!confirmed) return;
      await this.showInstaller('install');
    } catch (error) {
      toast?.('Error: ' + String(error));
    }
  }

  async checkVersion(): Promise<void> {
    try {
      const version = await this.installer.getInstalledVersion().catch(() => null);
      if (version) {
        alert('Codex', `Installed version: ${version}`);
        return;
      }
      const confirmed = await confirm('Codex is not installed', 'Install it now with npm?');
      if (confirmed) await this.showInstaller('install');
    } catch (error) {
      toast?.('Error: ' + String(error));
    }
  }

  async updateCodex(): Promise<void> {
    try {
      const confirmed = await confirm('Update Codex?', 'This runs npm install -g @openai/codex@latest.');
      if (!confirmed) return;
      await this.showInstaller('update');
    } catch (error) {
      toast?.('Error: ' + String(error));
    }
  }

  async uninstallCodex(): Promise<void> {
    let confirmed: boolean;
    try {
      confirmed = await confirm('Uninstall Codex?', 'This removes the global npm package.');
    } catch {
      return;
    }
    if (!confirmed) return;
    await this.showInstaller('uninstall');
  }

  private async showInstaller(mode: InstallMode): Promise<void> {
    this.installMode = mode;
    if (this.installing) {
      this.installPage?.present();
      toast?.('Codex operation already in progress.');
      return;
    }
    if (mode === 'uninstall') {
      await this.runUninstall();
      return;
    }
    if (!getExecutor()) {
      this.installPage?.open(mode);
      this.installPage?.setPhase('preparing', 'Background executor unavailable — opening terminal fallback…');
      await this.installViaTerminal();
      return;
    }
    await this.runInstaller(mode);
  }

  private async runInstaller(mode: InstallMode): Promise<void> {
    if (this.installing) {
      this.installPage?.present();
      return;
    }
    this.installMode = mode;
    const ui = this.installPage;
    ui?.open(mode);
    ui?.setIndeterminate(true, 'Starting…');
    this.installing = true;
    try {
      const result = await this.installer.install({
        onProgress: (update) => {
          ui?.setPhase(update.phase, update.message);
          ui?.setIndeterminate(true, update.message ?? 'Working…');
        },
        onLog: (line) => ui?.appendLog(line),
      });
      if (result.success) {
        ui?.complete(mode === 'update' ? 'Codex updated' : 'Codex installed', result.version);
        toast?.(result.version ? `Codex installed: ${result.version}` : 'Codex installed!');
      } else if (result.cancelled) {
        ui?.cancelled();
      } else {
        ui?.fail(result.error || 'Installation failed.');
        toast?.('Codex installation failed. See log for details.');
      }
    } finally {
      this.installing = false;
      ui?.setRunning(false);
    }
  }

  private async runUninstall(): Promise<void> {
    const ui = this.installPage;
    ui?.open('uninstall');
    ui?.setIndeterminate(true, 'Removing Codex…');
    this.installing = true;
    try {
      if (!getExecutor()) {
        await this.uninstallViaTerminal();
        ui?.complete('Codex uninstalled', undefined, false);
        return;
      }
      const ok = await this.installer.uninstall((line) => ui?.appendLog(line));
      if (ok) {
        ui?.complete('Codex uninstalled', undefined, false);
        toast?.('Codex uninstalled.');
      } else {
        ui?.fail('Uninstall failed. See log for details.');
      }
    } finally {
      this.installing = false;
      ui?.setRunning(false);
    }
  }

  private async installViaTerminal(): Promise<void> {
    try {
      const term = await terminal.create({ name: 'Install Codex' });
      await terminal.write(term.id, 'apk add --no-cache nodejs npm\r\n');
      await terminal.write(
        term.id,
        'npm install -g --loglevel verbose @openai/codex@latest\r\n',
      );
      await terminal.write(term.id, `${PATH_EXPORT_COMMAND}\r\n`);
      await terminal.write(term.id, `${buildVersionCommand('codex')}\r\n`);
      toast?.('Installing Codex in terminal…');
    } catch (error) {
      toast?.('Error: ' + String(error));
    }
  }

  private async uninstallViaTerminal(): Promise<void> {
    try {
      const term = await terminal.create({ name: 'Uninstall Codex' });
      await terminal.write(term.id, 'npm uninstall -g @openai/codex\r\n');
      toast?.('Uninstalling Codex in terminal…');
    } catch (error) {
      toast?.('Uninstall failed: ' + String(error));
    }
  }

  private async terminalPrefix(): Promise<string[]> {
    return [
      PATH_EXPORT_COMMAND,
      ...(await getEnvironmentLines(pluginContext)),
    ];
  }

  async openCodex(): Promise<void> {
    const version = await this.installer.getInstalledVersion().catch(() => null);
    if (!version) {
      const confirmed = await confirm('Codex is not installed', 'Install it now with npm?');
      if (confirmed) await this.showInstaller('install');
      return;
    }
    try {
      const term = await terminal.create({ name: 'Codex' });
      for (const line of await this.terminalPrefix()) await terminal.write(term.id, `${line}\r\n`);
      const cwd = this.getProjectDir();
      if (cwd) await terminal.write(term.id, `cd "${cwd}"\r\n`);
      await terminal.write(term.id, `${buildRunCommand('codex', '')}\r\n`);
    } catch (error) {
      alert('Error', String(error));
    }
  }

  async runStatus(): Promise<void> {
    const version = await this.installer.getInstalledVersion().catch(() => null);
    if (!version) {
      alert('Codex', 'Codex is not installed.');
      return;
    }
    try {
      const term = await terminal.create({ name: 'Codex Auth Status' });
      for (const line of await this.terminalPrefix()) await terminal.write(term.id, `${line}\r\n`);
      await terminal.write(term.id, `${buildRunCommand('codex', 'login status')}\r\n`);
    } catch (error) {
      alert('Error', String(error));
    }
  }

  async runDiagnostics(): Promise<void> {
    try {
      const term = await terminal.create({ name: 'Codex Diagnose' });
      await terminal.write(term.id, `${buildDiagnosticsCommand('codex')}\r\n`);
      toast?.('Codex diagnostics opened');
    } catch (error) {
      alert('Error', String(error));
    }
  }

  async destroy(): Promise<void> {
    if (this.installer.isRunning()) void this.installer.cancel();
    this.installPage?.destroy();
    this.installPage = null;
    if (this.sideBtn) {
      this.sideBtn.hide();
      this.sideBtn = null;
    }
    const commands = this.commandApi;
    if (commands) {
      try {
        this.registeredCommands.forEach((cmd) => commands.remove(cmd.name));
      } catch (e) {
        console.error('Codex: command removal failed', e);
      }
    }
    this.registeredCommands = [];
    this.commandApi = null;
    pluginContext = null;
  }
}

const win = window as Window & { acode?: AcodeModule };
if (win.acode) {
  const codexPlugin = new CodexPlugin();
  win.acode.setPluginInit(
    plugin.id,
    async (_baseUrl: string, $page: unknown, options: { cacheFileUrl: string; cacheFile: unknown; firstInit: boolean; ctx?: PluginContext | null }) => {
      await codexPlugin.init(options.firstInit, $page as PageLike | null, options.ctx ?? null);
    },
    {
      list: createSettingsList(),
      cb: (key: string, value: unknown) => {
        void (async () => {
          const ok = await saveSetting(pluginContext, key, value);
          if (!ok) toast?.('Could not save setting. Try again after Acode reloads.');
          else toast?.('Saved securely', 1500);
        })();
      },
    },
  );
  win.acode.setPluginUnmount(plugin.id, () => {
    void codexPlugin.destroy();
  });
}

export { selectInstallCommand };
