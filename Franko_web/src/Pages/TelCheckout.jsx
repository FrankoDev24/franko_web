import { Helmet } from 'react-helmet';
import CheckoutShared from './CheckoutShared';
export default function TelCheckout() {
  return (
    <main>
      <Helmet>
        <title>Checkout | Telecel Speed Shopping | Franko Trading</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <CheckoutShared telecel />
    </main>
  );
}
