# Plan Sonorama Completo

Sonorama presenta un solo plan de **$10.000 COP al año**. El plan de la cuenta administradora cubre a los integrantes autorizados de su iglesia. Cada integrante conserva los permisos de su función. El modo local de revisión permite probar las funciones con el cobro desactivado. Los cultos publicados siguen accesibles en lectura cuando vence el plan.

## Configuración del cobro

La vista local usa `SONORAMA_BILLING_MODE=off`. El plan tiene un cobro cada 12 meses.

1. Crea una aplicación de vendedor en Mercado Pago Colombia y consigue las credenciales del ambiente elegido. Inyecta `SONORAMA_MP_ACCESS_TOKEN` y `SONORAMA_MP_WEBHOOK_SECRET` como secretos del servidor. La aplicación delega la captura de datos de pago a Mercado Pago. [Configurar Checkout Pro](https://www.mercadopago.com.co/developers/es/docs/checkout-pro-preferences/overview)
2. Configura `SONORAMA_ORIGIN` con el dominio HTTPS. Registra `/api/billing/webhook` en el panel de Mercado Pago. Activa pagos, los eventos de suscripción y los de pago autorizado. [Notificaciones y firmas de Mercado Pago](https://www.mercadopago.com.co/developers/es/docs/checkout-pro-orders/resources/notifications/webhooks) · [Eventos de suscripción](https://www.mercadopago.com.co/developers/es/docs/links-and-debts/additional-content/your-integrations/notifications/additional-info)
3. Selecciona `SONORAMA_BILLING_MODE=test` en el entorno de prueba y usa cuentas de comprador y vendedor de prueba. Verifica aprobación, rechazo, regreso sin pago, renovación, cancelación y reembolso para la suscripción anual. [Compras de prueba](https://www.mercadopago.com.co/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases)
4. Configura `live` y sus credenciales en producción después de la validación. Las operaciones del ambiente de pruebas quedan diferenciadas de la licencia de producción.

## Validación de acceso

Sonorama valida la firma del webhook y consulta el pago en Mercado Pago antes de reconocer una licencia. Confirma la referencia, la moneda, el importe y el estado. La redirección de regreso solo abre el estado del plan. Los eventos repetidos actualizan la misma transacción. Un reembolso invalida la transacción correspondiente. Una cancelación de renovación conserva el periodo abonado.

Se probaron los contratos con respuestas simuladas del proveedor. Quedan las pruebas contra Mercado Pago con la cuenta de vendedor, el dominio público y credenciales de vendedor. [API de suscripciones](https://www.mercadopago.com.co/developers/es/reference/online-payments/subscriptions/overview)

