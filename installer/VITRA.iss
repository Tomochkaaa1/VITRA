; Inno Setup 7. Build with installer/build.ps1 from a Windows x64 release.
#define Project "https://github.com/Tomochkaaa1/VITRA"
#ifndef TestId
  #define Identity "local.vitra.widgets"
  #define Programs "{userprograms}\VITRA"
  #define Desktop "{userdesktop}\VITRA"
  #define RunKey "Software\Microsoft\Windows\CurrentVersion\Run"
  #define Destination "{localappdata}\Programs\VITRA"
#else
  ; Keep smoke tests away from the real shortcuts, startup entry and app mutex.
  #define Identity TestId
  #define Programs "{app}\TestMenu"
  #define Desktop Payload + "\TestDesktop"
  #define RunKey "Software\" + TestId
  #define Destination Payload + "\TestInstall"
#endif

[Setup]
AppId={#Identity}
AppName=VITRA
AppVersion={#Version}
AppVerName=VITRA {#Version}
AppPublisher=Tomochkaaa1
AppPublisherURL={#Project}
AppSupportURL={#Project}/issues
AppUpdatesURL={#Project}/releases/latest
VersionInfoVersion={#Version}.0
VersionInfoDescription=Установка VITRA для Windows x64
SetupArchitecture=x64
ArchitecturesAllowed=x64compatible
MinVersion=10.0
PrivilegesRequired=lowest
DefaultDirName={#Destination}
DisableDirPage=no
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableWelcomePage=yes
UninstallDisplayIcon={app}\VITRA.exe
UninstallDisplayName=VITRA
SetupMutex={#Identity}-setup
; tauri-plugin-single-instance uses <identifier>-sim even for portable builds.
AppMutex={#Identity}-sim
CloseApplications=no
WizardStyle=modern dynamic windows11
SetupIconFile=..\src-tauri\icons\icon.ico
WizardSmallImageFile=..\src-tauri\icons\icon.png
WizardImageFile=..\src-tauri\icons\icon.png
OutputBaseFilename=VITRA-Setup-x64
Compression=lzma2
SolidCompression=yes

[Languages]
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"

[Messages]
SetupAppRunningError=VITRA уже работает. Сохраните изменения и выберите «Выйти» в меню значка VITRA в трее.%n%nЗатем нажмите «ОК», чтобы продолжить установку.
UninstallAppRunningError=Сохраните изменения и выберите «Выйти» в меню значка VITRA в трее. Затем нажмите «ОК», чтобы продолжить удаление.
WizardSelectDir=VITRA {#Version}
SelectDirDesc=Виджеты и музыкальный плеер для Windows 11
SelectDirLabel3=Установка для текущего пользователя
SelectDirBrowseLabel=Папка установки
FinishedHeadingLabel=VITRA установлена
FinishedLabel=В меню «Пуск» доступны VITRA и отдельный ярлык плеера.%n%nЧтобы открыть галерею виджетов, нажмите на значок VITRA в трее.

[Files]
Source: "{#Payload}\VITRA.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\licenses\*.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "{#Bootstrapper}"; DestName: "MicrosoftEdgeWebview2Setup.exe"; Flags: dontcopy

[Icons]
Name: "{#Programs}\VITRA"; Filename: "{app}\VITRA.exe"
Name: "{#Programs}\VITRA Плеер"; Filename: "{app}\VITRA.exe"; Parameters: "--player"
Name: "{#Desktop}"; Filename: "{app}\VITRA.exe"; Check: WantDesktop; Flags: uninsneveruninstall

[Registry]
Root: HKCU; Subkey: "{#RunKey}"; ValueType: string; ValueName: "VITRA"; ValueData: """{app}\VITRA.exe"" --tray"; Check: WantStartup

[Run]
Filename: "{app}\VITRA.exe"; Description: "Открыть VITRA"; Flags: postinstall nowait skipifsilent

[Code]
const
  RuntimeKey = 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  StartupSuffix = '\VITRA.exe" --tray';
var
  DesktopBox, StartupBox: TNewCheckBox;
  RuntimePage: TOutputProgressWizardPage;
  PreviousDir: String;

function RuntimeInstalled(Root: Integer): Boolean;
var
  VersionString: String;
  VersionNumber: Int64;
begin
  Result := RegQueryStringValue(Root, RuntimeKey, 'pv', VersionString) and
    StrToVersion(VersionString, VersionNumber) and (VersionNumber > 0);
end;

function HasWebView: Boolean;
begin
  Result := RuntimeInstalled(HKLM32) or RuntimeInstalled(HKCU);
end;

function StartupCommand: String;
begin
  if not RegQueryStringValue(HKCU, '{#RunKey}', 'VITRA', Result) then
    Result := '';
end;

function OwnStartup: Boolean;
begin
  Result := CompareText(StartupCommand, ExpandConstant('"{app}\VITRA.exe" --tray')) = 0;
end;

function VitraStartup(Command: String): Boolean;
begin
  Result := (Length(Command) > Length(StartupSuffix)) and (Copy(Command, 1, 1) = '"') and
    (CompareText(Copy(Command, Length(Command) - Length(StartupSuffix) + 1, Length(StartupSuffix)), StartupSuffix) = 0);
end;

function OwnDesktop(Dir: String): Boolean;
var
  Shell, Link: Variant;
begin
  Result := False;
  if not FileExists(ExpandConstant('{#Desktop}.lnk')) then exit;
  try
    Shell := CreateOleObject('WScript.Shell');
    Link := Shell.CreateShortcut(ExpandConstant('{#Desktop}.lnk'));
    Result := CompareText(Link.TargetPath, AddBackslash(Dir) + 'VITRA.exe') = 0;
  except
    Log(GetExceptionMessage);
  end;
end;

function AddOption(Caption: String; Y: Integer): TNewCheckBox;
begin
  Result := TNewCheckBox.Create(WizardForm);
  Result.Parent := WizardForm.DirEdit.Parent;
  Result.SetBounds(WizardForm.DirEdit.Left, Y, WizardForm.DirBrowseButton.Left +
    WizardForm.DirBrowseButton.Width - WizardForm.DirEdit.Left, ScaleY(20));
  Result.Caption := Caption;
end;

procedure InitializeWizard;
var
  Command: String;
begin
  PreviousDir := GetPreviousData('InstallDir', '');
  if PreviousDir <> '' then begin
    WizardForm.DirEdit.ReadOnly := True;
    WizardForm.DirBrowseButton.Enabled := False;
    WizardForm.SelectDirLabel.Caption := 'Обновление с сохранением настроек и заметок';
  end;
  DesktopBox := AddOption('Создать &ярлык на рабочем столе',
    WizardForm.DirEdit.Top + WizardForm.DirEdit.Height + ScaleY(18));
  DesktopBox.Checked := OwnDesktop(PreviousDir);
  DesktopBox.Enabled := DesktopBox.Checked or not FileExists(ExpandConstant('{#Desktop}.lnk'));
  StartupBox := AddOption('&Запускать VITRA в трее при входе в Windows',
    DesktopBox.Top + DesktopBox.Height + ScaleY(6));
  Command := StartupCommand;
  StartupBox.Checked := VitraStartup(Command);
  StartupBox.Enabled := StartupBox.Checked or (Command = '');
  if not HasWebView then
    WizardForm.SelectDirLabel.Caption := 'Для установки Microsoft WebView2 потребуется интернет.';
  RuntimePage := CreateOutputProgressPage('Установка Microsoft WebView2',
    'Для подключения к серверам Microsoft нужен интернет.');
  with WizardForm.WizardBitmapImage2 do begin
    Top := (Height - Width) div 2;
    Height := Width;
  end;
end;

procedure RegisterPreviousData(PreviousDataKey: Integer);
begin
  SetPreviousData(PreviousDataKey, 'InstallDir', ExpandConstant('{app}'));
end;

procedure CurPageChanged(Page: Integer);
begin
  if Page = wpSelectDir then begin
    if PreviousDir = '' then
      WizardForm.NextButton.Caption := '&Установить'
    else
      WizardForm.NextButton.Caption := '&Обновить';
  end;
end;

function WantDesktop: Boolean;
begin
  Result := DesktopBox.Checked;
end;

function WantStartup: Boolean;
begin
  Result := StartupBox.Checked;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ExitCode: Integer;
  InstalledVersion, NewVersion: Int64;
  Exe: String;
begin
  Result := '';
  Exe := ExpandConstant('{app}\VITRA.exe');
  if (PreviousDir <> '') and (CompareText(PreviousDir, ExpandConstant('{app}')) <> 0) then
    Result := 'Для смены папки сначала удалите VITRA через параметры Windows.'
  else if (PreviousDir = '') and (FileExists(Exe) or FileExists(ExpandConstant('{app}\WebView2Loader.dll'))) then
    Result := 'В этой папке уже есть файлы программы. Выберите отдельную папку для установки VITRA.'
  else if GetPackedVersion(Exe, InstalledVersion) and StrToVersion('{#Version}.0', NewVersion)
    and (ComparePackedVersion(InstalledVersion, NewVersion) > 0) then
    Result := 'Уже установлена более новая версия VITRA.';
  if (Result <> '') or HasWebView then exit;
  RuntimePage.SetText('Загрузка и установка среды для отображения виджетов…', '');
  RuntimePage.Show;
  try
    ExtractTemporaryFile('MicrosoftEdgeWebview2Setup.exe');
    if not Exec(ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe'), '/silent /install',
      '', SW_HIDE, ewWaitUntilTerminated, ExitCode) or not HasWebView then
      Result := 'Не удалось установить Microsoft WebView2. Проверьте подключение к интернету и повторите установку.';
  finally
    RuntimePage.Hide;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then begin
    if not WantStartup and VitraStartup(StartupCommand) then
      RegDeleteValue(HKCU, '{#RunKey}', 'VITRA');
    if not WantDesktop and OwnDesktop(PreviousDir) then
      DeleteFile(ExpandConstant('{#Desktop}.lnk'));
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then begin
    if OwnStartup then
      RegDeleteValue(HKCU, '{#RunKey}', 'VITRA');
    if OwnDesktop(ExpandConstant('{app}')) then
      DeleteFile(ExpandConstant('{#Desktop}.lnk'));
  end;
end;
