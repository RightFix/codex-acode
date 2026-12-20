import plugin from '../plugin.json';

interface AcodeAlert {
  (title: string, message: string): void;
}
interface AcodePrompt {
  (title: string, message?: string): Promise<string | null>;
}
interface AcodeConfirm {
  (title: string, message?: string): Promise<boolean>;
}
interface AcodeSelect {
  (title: string, options: string[]): Promise<string | null>;
}
interface Terminal { id: string; }
interface TerminalModule {
  create(options: { name: string }): Promise<Terminal>;
  write(id: string, content: string): Promise<void>;
}
interface AcodeCommand {
  name: string;
  description: string;
  requiresView?: boolean;
  exec: (view?: unknown, args?: unknown) => void | Promise<void>;
}
interface CommandApi {
  add: (cmd: AcodeCommand) => void;
  remove: (name: string) => void;
}
interface CommandsModule {
  addCommand?: (cmd: AcodeCommand) => void;
  removeCommand?: (name: string) => void;
  registry?: { add: (cmd: AcodeCommand) => void; remove: (name: string) => void };
}
interface AcodeModule {
  require: (module: string) => unknown;
  addIcon?: (icon: string, url: string) => void;
  addCommand?: (cmd: AcodeCommand) => void;
  removeCommand?: (name: string) => void;
  toast?: (message: string, duration?: number) => void;
  setPluginInit: (id: string, initFn: (baseUrl: string, $page: unknown, ctx: { cacheFileUrl: string; firstInit: boolean }) => Promise<void>) => void;
  setPluginUnmount: (id: string, unmount: () => void) => void;
}
// interface SideButtonOptions {
//   text: string;
//   icon: string;
//   onclick: () => void | Promise<void>;
//   backgroundColor?: string;
//   textColor?: string;
// }
interface SideButton { show: () => void; hide: () => void }

let acode!: AcodeModule;
let editorManager!: { isCodeMirror: boolean; activeFile?: { path?: string; uri?: string; location?: string } | null; editor?: { commands: { addCommand: (cmd: AcodeCommand) => void; removeCommand: (name: string) => void } } };
let alert!: AcodeAlert;
let prompt!: AcodePrompt;
let confirm!: AcodeConfirm;
let select!: AcodeSelect;
let terminal!: TerminalModule;
let toast: ((message: string, duration?: number) => void) | undefined;

class CodexPlugin {
  private sideBtn: SideButton | null = null;
  private autoInstalled = false;
  private commandApi: CommandApi | null = null;
  private registeredCommands: AcodeCommand[] = [];

  async init(_baseUrl: string, firstInit = false): Promise<void> {
    const win = window as Window & { acode?: AcodeModule; editorManager?: { isCodeMirror: boolean; editor?: { commands: { addCommand: (cmd: AcodeCommand) => void; removeCommand: (name: string) => void } } } };
    acode = win.acode as AcodeModule;
    editorManager = win.editorManager as { isCodeMirror: boolean; activeFile?: { path?: string; uri?: string; location?: string } | null; editor?: { commands: { addCommand: (cmd: AcodeCommand) => void; removeCommand: (name: string) => void } } };

    // Same order as the Tmux plugin: create the side button before requiring
    // dialogs/terminal, so a missing optional module can never suppress it.
    try { this.setupSideButton(); }
    catch (e) { console.error('Codex:: side button setup failed', e); }

    try { alert = acode.require('alert') as AcodeAlert; } catch { /* optional */ }
    try { prompt = acode.require('prompt') as AcodePrompt; } catch { /* optional */ }
    try { confirm = acode.require('confirm') as AcodeConfirm; } catch { /* optional */ }
    try { select = acode.require('select') as AcodeSelect; } catch { /* optional */ }
    try { terminal = acode.require('terminal') as TerminalModule; } catch { /* optional */ }
    try { toast = acode.require('toast') as ((message: string, duration?: number) => void) | undefined; } catch { toast = undefined; }

    try { this.registerCommands(); }
    catch (e) { console.error('Codex:: command registration failed', e); }

    if (firstInit) {
      await this.autoInstall();
    }
  }

  /**
   * Resolve add/remove independently so a build that exposes addCommand but not
   * removeCommand still registers commands into the palette registry.
   */
  private getCommands(): CommandApi {
    if (this.commandApi) return this.commandApi;

    let add: ((cmd: AcodeCommand) => void) | null = null;
    let remove: ((name: string) => void) | null = null;

    try {
      const cmds = acode.require('commands') as CommandsModule | null | undefined;
      if (cmds) {
        if (typeof cmds.addCommand === 'function') add = (cmd) => cmds.addCommand!(cmd);
        else if (cmds.registry && typeof cmds.registry.add === 'function') {
          add = (cmd) => cmds.registry!.add(cmd);
        }
        if (typeof cmds.removeCommand === 'function') remove = (name) => cmds.removeCommand!(name);
        else if (cmds.registry && typeof cmds.registry.remove === 'function') {
          remove = (name) => cmds.registry!.remove(name);
        }
      }
    } catch { /* fall through */ }

    try {
      if (!add && typeof acode.addCommand === 'function') add = (cmd) => acode.addCommand!(cmd);
      if (!remove && typeof acode.removeCommand === 'function') remove = (name) => acode.removeCommand!(name);
    } catch { /* fall through */ }

    const editorCommands = editorManager?.editor?.commands;
    if (editorCommands) {
      if (!add && typeof editorCommands.addCommand === 'function') {
        add = (cmd) => editorCommands.addCommand(cmd);
      }
      if (!remove && typeof editorCommands.removeCommand === 'function') {
        remove = (name) => editorCommands.removeCommand(name);
      }
    }

    this.commandApi = {
      add: add ?? (() => console.warn('Codex:: no command registration API available')),
      remove: remove ?? (() => {}),
    };
    return this.commandApi;
  }

  registerCommands(): void {
    const commands = this.getCommands();

    // requiresView: false keeps these terminal commands available from the
    // palette even when no file/editor is open.
    this.registeredCommands = [
      { name: 'codex-install', description: 'Codex: Install', requiresView: false, exec: () => this.installcodex() },
      { name: 'codex-update', description: 'Codex: Update', requiresView: false, exec: () => this.updatecodex() },
      { name: 'codex-uninstall', description: 'Codex: Uninstall', requiresView: false, exec: () => this.uninstallcodex() },
      { name: 'codex-version', description: 'Codex: Check Version', requiresView: false, exec: () => this.checkVersion() },
      { name: 'codex-run', description: 'Codex: Run', requiresView: false, exec: () => this.runcodex() },
      { name: 'codex-menu', description: 'Codex: Show Menu', requiresView: false, exec: () => this.showcodexMenu() },
    ];

    try {
      this.registeredCommands.forEach(cmd => commands.add(cmd));
    } catch (e) { console.error('Codex:: command registration failed', e); }
  }

  private setupSideButton(): void {
    // Mirrors the Tmux plugin's working implementation.
    const SideButton = acode.require('sideButton') as (options: {
      text: string;
      icon: string;
      onclick: () => void | Promise<void>;
      backgroundColor?: string;
      textColor?: string;
    }) => { show: () => void; hide: () => void };

    this.sideBtn = SideButton({
      text: 'Codex',
      icon: 'codex-icon',
      onclick: () => this.showcodexMenu(),
      backgroundColor: '#3941FF',
      textColor: '#fff',
    });

    this.sideBtn.show();
  }

  async showcodexMenu() {
    const options = ['Install','Open' ,'Update', 'Uninstall', 'Check version'];
    try {
      const action = await select('Codex Menu', options);
      if (!action) return;
      switch (action) {
        case 'Install': await this.installcodex(); break;
         case 'Open': await this.runcodex(); break;   
        case 'Update': await this.updatecodex(); break;
        case 'Uninstall': await this.uninstallcodex(); break;
        case 'Check version': await this.checkVersion(); break;
      }
    } catch (e) { console.error('Codex:: Menu error:', e); }
  }

  /** Auto-install on first plugin download (ask user first). */
  private async autoInstall(): Promise<void> {
    if (this.autoInstalled) return;
    try {
      const confirmed = await confirm('Welcome!', 'Codex is not installed. Install it now?');
      if (!confirmed) {
        toast?.('Codex install skipped. Use Codex: Install anytime.');
        return;
      }
      const term = await terminal.create({ name: 'Install codex' });
      await terminal.write(term.id, 'apk add curl npm nodejs \r\n');
      await terminal.write(term.id, 'npm install -g @openai/codex \r\n');
      await terminal.write(term.id, 'codex --version\r\n');
      await terminal.write(term.id, 'exit \r\n');
      this.autoInstalled = true;
      toast?.('Codex installed!');
    } catch (e) {
      toast?.('Auto-install failed. Use Codex: Install manually.');
    }
  }

  async installcodex(): Promise<void> {
    try {
      const term = await terminal.create({ name: 'Install codex' });
      await terminal.write(term.id, 'apk add curl npm nodejs \r\n');
      await terminal.write(term.id, 'npm install -g @openai/codex \r\n');
      await terminal.write(term.id, 'codex --version\r\n');
      await terminal.write(term.id, 'exit \r\n');
      toast?.('Installing Codex...');
    } catch (error) { toast?.('Error: ' + String(error)); }
  }

  async updatecodex(): Promise<void> {
    try {
      const term = await terminal.create({ name: 'Install codex' });
      await terminal.write(term.id, 'codex update\r\n');
      await terminal.write(term.id, 'codex --version\r\n');
      await terminal.write(term.id, 'exit \r\n');
      toast?.('Updating Codex...');
    } catch (error) { toast?.('Error: ' + String(error)); }
  }

  async uninstallcodex(): Promise<void> {
    let confirmed: boolean;
    try { confirmed = await confirm('Uninstall Codex?', 'Are you sure?'); }
    catch (e) { return; }
    if (!confirmed) return;
    try {
      const term = await terminal.create({ name: 'Uninstall codex' });
      await terminal.write(term.id, 'codex uninstall\r\n');
      await terminal.write(term.id, 'exit \r\n');
      toast?.('Codex uninstalled.');
    } catch (error) { toast?.('Error: ' + String(error)); }
  }

  async checkVersion(): Promise<void> {
    try {
      const term = await terminal.create({ name: 'Check Version' });
      await terminal.write(term.id, 'codex --version\r\n');
    } catch (error) { toast?.('Error: ' + String(error)); }
  }

  async runcodex(): Promise<void> {
    try {
      const term = await terminal.create({ name: 'Run codex' });
      const cwd = this.getProjectDir();
      if (cwd) await terminal.write(term.id, `cd "${cwd}"\r\n`);
      await terminal.write(term.id, 'codex\r\n');
    } catch (error) { toast?.('Error: ' + String(error)); }
  }

  private getDirectory(filePath: string): string | null {
    const parts = filePath.split('/');
    parts.pop();
    const newPath = parts.join('/') || '/';
    if (newPath.includes('files/alpine/home')) {
      const paths = newPath.split('files/alpine/home');
      return paths[1] || '';
    }
    const paths = newPath.split('storage/emulated/0');
    return `../sdcard${paths[1] || ''}`;
  }
  private getProjectDir(): string | null {
    const file = editorManager.activeFile as { path?: string; uri?: string; location?: string } | null;
    const filePath = file?.path ?? file?.uri ?? file?.location ?? '';
    if (!filePath) return null;
    return this.getDirectory(filePath);
  }

  async destroy(): Promise<void> {
    if (this.sideBtn) {
      this.sideBtn.hide();
      this.sideBtn = null;
    }

    const commands = this.commandApi;
    if (commands) {
      try {
        this.registeredCommands.forEach(cmd => commands.remove(cmd.name));
      } catch (e) { console.error('Codex:: command removal failed', e); }
    }
    this.registeredCommands = [];
    this.commandApi = null;
  }
}

const win = window as Window & { acode?: AcodeModule };
if (win.acode) {
  const Codex = new CodexPlugin();
  win.acode.setPluginInit(plugin.id, async (baseUrl, _page, { firstInit }) => {
    await Codex.init(baseUrl, firstInit);
  });
  win.acode.setPluginUnmount(plugin.id, () => Codex.destroy());
}

export {};
