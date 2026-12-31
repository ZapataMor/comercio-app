<?php

namespace App\Models\Concerns;

use App\Models\User;

/**
 * El enlace en vivo de un viaje (Viaje y Salida) sabe quién lo mandó: después
 * del código del viaje lleva una firma de esa persona. Así la página dice
 * «Laura está compartiendo…» y muestra al otro. La firma no se puede inventar
 * ni dice de qué cuenta es; los enlaces de antes, sin ella, siguen sirviendo.
 */
trait CompartidoEnVivo
{
    /** Quienes pueden compartirlo: el conductor y a quienes lleva. @return iterable<User|null> */
    abstract protected function quienesVan(): iterable;

    /** El código para el enlace de esa persona. */
    protected function codigoDe(?User $quien): string
    {
        return $this->seguimiento.($quien ? $this->firmaDe($quien) : '');
    }

    /** Quién mandó el enlace; null si es de antes o la firma no es de nadie del viaje. */
    public function compartidoPor(string $codigo): ?User
    {
        $firma = substr($codigo, 32);
        if ($firma === '') {
            return null;
        }
        foreach ($this->quienesVan() as $quien) {
            if ($quien && hash_equals($this->firmaDe($quien), $firma)) {
                return $quien;
            }
        }

        return null;
    }

    private function firmaDe(User $quien): string
    {
        return substr(hash_hmac('sha256', "viaje-en-vivo:{$this->seguimiento}:{$quien->id}", (string) config('app.key')), 0, 16);
    }
}
