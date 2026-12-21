import { Helmet } from 'react-helmet';
import CheckoutShared from './CheckoutShared';
export default function Checkout() {
  return (
    <main>
      <Helmet>
        <title>Checkout | Franko Trading</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <CheckoutShared />
    </main>
  );
}
