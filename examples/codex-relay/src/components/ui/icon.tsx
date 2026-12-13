import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  Asterisk,
  Atom,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Copy,
  ExternalLink,
  File,
  FileDiff,
  Folder,
  Gem,
  GitBranch,
  GitPullRequest,
  Globe,
  Hand,
  Image,
  Laptop,
  LoaderCircle,
  LogOut,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shell,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquarePen,
  Terminal,
  Trash2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import type { ComponentProps } from "react";

export type AppIconName =
  | "agentAsterisk"
  | "agentAtom"
  | "agentGem"
  | "agentShell"
  | "archive"
  | "attach"
  | "branch"
  | "closeMenu"
  | "chevronRight"
  | "check"
  | "controls"
  | "copy"
  | "expand"
  | "externalLink"
  | "fast"
  | "file"
  | "fileDiff"
  | "folder"
  | "goal"
  | "web"
  | "menu"
  | "model"
  | "newChat"
  | "newThread"
  | "permissions"
  | "permissionsAuto"
  | "permissionsDefault"
  | "permissionsFull"
  | "pin"
  | "preview"
  | "previewHide"
  | "pullRequest"
  | "refresh"
  | "rewind"
  | "running"
  | "search"
  | "send"
  | "sendToLine"
  | "sidebarHide"
  | "sidebarShow"
  | "back"
  | "forward"
  | "settings"
  | "signOut"
  | "stop"
  | "terminal"
  | "trash"
  | "up"
  | "upload"
  | "voice"
  | "warning"
  | "workspace"
  | "x";

type IconProps = Omit<ComponentProps<typeof Search>, "color"> & {
  name: AppIconName;
  tintColor?: string;
};

function Icon({ name, size = 16, tintColor, strokeWidth = 2, ...props }: IconProps) {
  const shared = { color: tintColor, size, strokeWidth, ...props };
  switch (name) {
    case "agentAsterisk":
      return <Asterisk {...shared} />;
    case "agentAtom":
      return <Atom {...shared} />;
    case "agentGem":
      return <Gem {...shared} />;
    case "agentShell":
      return <Shell {...shared} />;
    case "archive":
      return <Archive {...shared} />;
    case "attach":
      return <Image {...shared} />;
    case "branch":
      return <GitBranch {...shared} />;
    case "check":
      return <Check {...shared} />;
    case "closeMenu":
    case "menu":
      return <Menu {...shared} />;
    case "chevronRight":
      return <ChevronRight {...shared} />;
    case "controls":
      return <SlidersHorizontal {...shared} />;
    case "copy":
      return <Copy {...shared} />;
    case "expand":
      return <ChevronDown {...shared} />;
    case "externalLink":
      return <ExternalLink {...shared} />;
    case "fast":
    case "permissionsAuto":
      return <Zap {...shared} />;
    case "file":
      return <File {...shared} />;
    case "fileDiff":
      return <FileDiff {...shared} />;
    case "folder":
      return <Folder {...shared} />;
    case "goal":
      return <CircleCheck {...shared} />;
    case "web":
      return <Globe {...shared} />;
    case "model":
      return <Sparkles {...shared} />;
    case "newChat":
      return <SquarePen {...shared} />;
    case "newThread":
      return <Plus {...shared} />;
    case "permissions":
      return <Shield {...shared} />;
    case "permissionsDefault":
      return <Hand {...shared} />;
    case "permissionsFull":
      return <ShieldCheck {...shared} />;
    case "pin":
      return <Pin {...shared} />;
    case "preview":
      return <PanelRightOpen {...shared} />;
    case "previewHide":
      return <PanelRightClose {...shared} />;
    case "pullRequest":
      return <GitPullRequest {...shared} />;
    case "refresh":
      return <RefreshCw {...shared} />;
    case "rewind":
      return <RotateCcw {...shared} />;
    case "running":
      return <LoaderCircle {...shared} />;
    case "search":
      return <Search {...shared} />;
    case "send":
    case "up":
      return <ArrowUp {...shared} />;
    case "sendToLine":
      return <ArrowRightToLine {...shared} />;
    case "sidebarHide":
      return <PanelLeftClose {...shared} />;
    case "sidebarShow":
      return <PanelLeftOpen {...shared} />;
    case "back":
      return <ArrowLeft {...shared} />;
    case "forward":
      return <ArrowRight {...shared} />;
    case "settings":
      return <Settings {...shared} />;
    case "signOut":
      return <LogOut {...shared} />;
    case "stop":
      return <Square {...shared} />;
    case "terminal":
      return <Terminal {...shared} />;
    case "trash":
      return <Trash2 {...shared} />;
    case "upload":
      return <Upload {...shared} />;
    case "voice":
      return <Mic {...shared} />;
    case "warning":
      return <CircleAlert {...shared} />;
    case "workspace":
      return <Laptop {...shared} />;
    case "x":
      return <X {...shared} />;
  }
}

export { Icon };
