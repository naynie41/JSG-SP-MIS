<?php

declare(strict_types=1);

namespace App\Support;

use App\Domain\Access\Scopes\MdaScope;
use App\Domain\Shared\Scopes\ArchivedScope;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;

/**
 * Eager-load constraint for a relation whose NAME is shown beside a record the caller may
 * already read: the other agency on a referral, a since-archived programme on a delivery.
 * It lifts the ownership and archive scopes but keeps soft deletes, so a deleted record
 * comes back as null. Use it only where a resource emits the name and nothing else.
 */
final class NameLookup
{
    /**
     * @param  list<string>  $relations
     * @return array<string, Closure>
     */
    public static function across(array $relations): array
    {
        return array_fill_keys(
            $relations,
            static fn (Builder|Relation $query) => $query->withoutGlobalScopes([MdaScope::class, ArchivedScope::class]),
        );
    }
}
