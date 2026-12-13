// The gallery's components, in the order of the shadcn/ui docs, and one demo each (src/demos).
import { AccordionDemo } from './demos/accordion';
import { AlertDemo } from './demos/alert';
import { AlertDialogDemo } from './demos/alert-dialog';
import { AspectRatioDemo } from './demos/aspect-ratio';
import { AvatarDemo } from './demos/avatar';
import { BadgeDemo } from './demos/badge';
import { BreadcrumbDemo } from './demos/breadcrumb';
import { ButtonDemo } from './demos/button';
import { ButtonGroupDemo } from './demos/button-group';
import { CalendarDemo } from './demos/calendar';
import { CardDemo } from './demos/card';
import { CarouselDemo } from './demos/carousel';
import { ChartDemo } from './demos/chart';
import { CheckboxDemo } from './demos/checkbox';
import { CollapsibleDemo } from './demos/collapsible';
import { CommandDemo } from './demos/command';
import { ContextMenuDemo } from './demos/context-menu';
import { DialogDemo } from './demos/dialog';
import { DrawerDemo } from './demos/drawer';
import { DropdownMenuDemo } from './demos/dropdown-menu';
import { EmptyDemo } from './demos/empty';
import { FormDemo } from './demos/form';
import { HoverCardDemo } from './demos/hover-card';
import { InputDemo } from './demos/input';
import { InputOTPDemo } from './demos/input-otp';
import { ItemDemo } from './demos/item';
import { KbdDemo } from './demos/kbd';
import { LabelDemo } from './demos/label';
import { MenubarDemo } from './demos/menubar';
import { NativeSelectDemo } from './demos/native-select';
import { NavigationMenuDemo } from './demos/navigation-menu';
import { PaginationDemo } from './demos/pagination';
import { PopoverDemo } from './demos/popover';
import { ProgressDemo } from './demos/progress';
import { RadioGroupDemo } from './demos/radio-group';
import { ResizableDemo } from './demos/resizable';
import { ScrollAreaDemo } from './demos/scroll-area';
import { SelectDemo } from './demos/select';
import { SeparatorDemo } from './demos/separator';
import { SheetDemo } from './demos/sheet';
import { SkeletonDemo } from './demos/skeleton';
import { SliderDemo } from './demos/slider';
import { SonnerDemo } from './demos/sonner';
import { SpinnerDemo } from './demos/spinner';
import { SwitchDemo } from './demos/switch';
import { TableDemo } from './demos/table';
import { TabsDemo } from './demos/tabs';
import { TextareaDemo } from './demos/textarea';
import { ToggleDemo } from './demos/toggle';
import { ToggleGroupDemo } from './demos/toggle-group';
import { TooltipDemo } from './demos/tooltip';

export type Entry = { id: string; title: string; description: string };

export const COMPONENTS: Entry[] = [
  { id: 'accordion', title: 'Accordion', description: 'Vertically stacked headings that each reveal a section.' },
  { id: 'alert', title: 'Alert', description: 'A callout for user attention.' },
  {
    id: 'alert-dialog',
    title: 'Alert Dialog',
    description: 'A modal dialog that interrupts with important content and expects a response.',
  },
  { id: 'aspect-ratio', title: 'Aspect Ratio', description: 'Displays content within a desired ratio.' },
  { id: 'avatar', title: 'Avatar', description: 'An image element with a fallback for representing the user.' },
  { id: 'badge', title: 'Badge', description: 'A badge or a component that looks like a badge.' },
  { id: 'breadcrumb', title: 'Breadcrumb', description: 'The path to the current resource as a hierarchy of links.' },
  { id: 'button', title: 'Button', description: 'A button or a component that looks like a button.' },
  {
    id: 'button-group',
    title: 'Button Group',
    description: 'A container that groups related buttons with consistent styling.',
  },
  { id: 'calendar', title: 'Calendar', description: 'A date field that lets users enter and edit a date.' },
  { id: 'card', title: 'Card', description: 'A card with a header, content and footer.' },
  { id: 'carousel', title: 'Carousel', description: 'A carousel with motion and swipe.' },
  { id: 'chart', title: 'Chart', description: 'Bar chart of two series.' },
  { id: 'checkbox', title: 'Checkbox', description: 'A control that toggles between checked and not checked.' },
  {
    id: 'collapsible',
    title: 'Collapsible',
    description: 'An interactive component that expands and collapses a panel.',
  },
  { id: 'command', title: 'Command', description: 'A fast, composable command menu with filtering.' },
  { id: 'context-menu', title: 'Context Menu', description: 'A menu opened by a right click or a long press.' },
  { id: 'dialog', title: 'Dialog', description: 'A window overlaid on the page.' },
  { id: 'drawer', title: 'Drawer', description: 'A drawer that slides in from the bottom of the screen.' },
  { id: 'dropdown-menu', title: 'Dropdown Menu', description: 'A menu of actions or functions, opened by a button.' },
  { id: 'empty', title: 'Empty', description: 'An empty state.' },
  { id: 'form', title: 'Field', description: 'Form fields with labels, descriptions and errors.' },
  { id: 'hover-card', title: 'Hover Card', description: 'Preview content behind a link, on hover or focus.' },
  { id: 'input', title: 'Input', description: 'A form input field, alone and in an input group.' },
  { id: 'input-otp', title: 'Input OTP', description: 'A one-time password input of separate slots.' },
  { id: 'item', title: 'Item', description: 'A flexible row of media, content and actions.' },
  { id: 'kbd', title: 'Kbd', description: 'Displays a keyboard key or shortcut.' },
  { id: 'label', title: 'Label', description: 'An accessible label for a control.' },
  { id: 'menubar', title: 'Menubar', description: 'A persistent row of menus.' },
  { id: 'native-select', title: 'Native Select', description: 'The platform select, styled.' },
  { id: 'navigation-menu', title: 'Navigation Menu', description: 'A collection of links for navigating a site.' },
  { id: 'pagination', title: 'Pagination', description: 'Page navigation with next and previous links.' },
  { id: 'popover', title: 'Popover', description: 'Rich content in a portal, opened by a button.' },
  { id: 'progress', title: 'Progress', description: 'An indicator of the progress of a task.' },
  { id: 'radio-group', title: 'Radio Group', description: 'A set of radio buttons, one checked at a time.' },
  { id: 'resizable', title: 'Resizable', description: 'Resizable panel groups and layouts.' },
  { id: 'scroll-area', title: 'Scroll Area', description: 'A scrollable region with styled content.' },
  { id: 'select', title: 'Select', description: 'A list of options for the user to pick from, opened by a button.' },
  { id: 'separator', title: 'Separator', description: 'Visually or semantically separates content.' },
  { id: 'sheet', title: 'Sheet', description: 'A dialog that slides in from an edge of the screen.' },
  { id: 'skeleton', title: 'Skeleton', description: 'A placeholder while content loads.' },
  { id: 'slider', title: 'Slider', description: 'An input where the user selects a value within a range.' },
  { id: 'sonner', title: 'Sonner', description: 'An opinionated toast.' },
  { id: 'spinner', title: 'Spinner', description: 'An indicator that something is loading.' },
  { id: 'switch', title: 'Switch', description: 'A control that toggles between on and off.' },
  { id: 'table', title: 'Table', description: 'A responsive table.' },
  { id: 'tabs', title: 'Tabs', description: 'Layered sections of content, one shown at a time.' },
  { id: 'textarea', title: 'Textarea', description: 'A multi-line text field.' },
  { id: 'toggle', title: 'Toggle', description: 'A two-state button that can be on or off.' },
  { id: 'toggle-group', title: 'Toggle Group', description: 'A set of two-state buttons.' },
  { id: 'tooltip', title: 'Tooltip', description: 'Information shown on hover, focus or a press.' },
];

/** The demo of a component: a branch per demo, so the build checks each element's type. */
export function Demo({ id }: { id: string }) {
  switch (id) {
    case 'accordion':
      return <AccordionDemo />;
    case 'alert':
      return <AlertDemo />;
    case 'alert-dialog':
      return <AlertDialogDemo />;
    case 'aspect-ratio':
      return <AspectRatioDemo />;
    case 'avatar':
      return <AvatarDemo />;
    case 'badge':
      return <BadgeDemo />;
    case 'breadcrumb':
      return <BreadcrumbDemo />;
    case 'button':
      return <ButtonDemo />;
    case 'button-group':
      return <ButtonGroupDemo />;
    case 'calendar':
      return <CalendarDemo />;
    case 'card':
      return <CardDemo />;
    case 'carousel':
      return <CarouselDemo />;
    case 'chart':
      return <ChartDemo />;
    case 'checkbox':
      return <CheckboxDemo />;
    case 'collapsible':
      return <CollapsibleDemo />;
    case 'command':
      return <CommandDemo />;
    case 'context-menu':
      return <ContextMenuDemo />;
    case 'dialog':
      return <DialogDemo />;
    case 'drawer':
      return <DrawerDemo />;
    case 'dropdown-menu':
      return <DropdownMenuDemo />;
    case 'empty':
      return <EmptyDemo />;
    case 'form':
      return <FormDemo />;
    case 'hover-card':
      return <HoverCardDemo />;
    case 'input':
      return <InputDemo />;
    case 'input-otp':
      return <InputOTPDemo />;
    case 'item':
      return <ItemDemo />;
    case 'kbd':
      return <KbdDemo />;
    case 'label':
      return <LabelDemo />;
    case 'menubar':
      return <MenubarDemo />;
    case 'native-select':
      return <NativeSelectDemo />;
    case 'navigation-menu':
      return <NavigationMenuDemo />;
    case 'pagination':
      return <PaginationDemo />;
    case 'popover':
      return <PopoverDemo />;
    case 'progress':
      return <ProgressDemo />;
    case 'radio-group':
      return <RadioGroupDemo />;
    case 'resizable':
      return <ResizableDemo />;
    case 'scroll-area':
      return <ScrollAreaDemo />;
    case 'select':
      return <SelectDemo />;
    case 'separator':
      return <SeparatorDemo />;
    case 'sheet':
      return <SheetDemo />;
    case 'skeleton':
      return <SkeletonDemo />;
    case 'slider':
      return <SliderDemo />;
    case 'sonner':
      return <SonnerDemo />;
    case 'spinner':
      return <SpinnerDemo />;
    case 'switch':
      return <SwitchDemo />;
    case 'table':
      return <TableDemo />;
    case 'tabs':
      return <TabsDemo />;
    case 'textarea':
      return <TextareaDemo />;
    case 'toggle':
      return <ToggleDemo />;
    case 'toggle-group':
      return <ToggleGroupDemo />;
    case 'tooltip':
      return <TooltipDemo />;
    default:
      return null;
  }
}
