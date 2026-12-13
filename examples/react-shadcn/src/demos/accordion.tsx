import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../components/ui/accordion';

export function AccordionDemo() {
  return (
    <Accordion type="single" collapsible defaultValue="shipping" className="w-full">
      <AccordionItem value="shipping">
        <AccordionTrigger data-testid="shipping-trigger">What are your shipping options?</AccordionTrigger>
        <AccordionContent>We offer standard (5-7 days), express (2-3 days), and overnight shipping.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="returns">
        <AccordionTrigger data-testid="returns-trigger">What is your return policy?</AccordionTrigger>
        <AccordionContent>
          Returns are accepted within 30 days of delivery, unused and in the original packaging.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="support">
        <AccordionTrigger data-testid="support-trigger">How can I contact customer support?</AccordionTrigger>
        <AccordionContent>Reach us by email or live chat, Monday to Friday, 9am to 5pm.</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
