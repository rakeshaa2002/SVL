package com.nexorcrm.backend.repo;

import com.nexorcrm.backend.entity.UserGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserGroupRepository extends JpaRepository<UserGroup, Long> {
    List<UserGroup> findAllByOrderByIdDesc();

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndInstitutionNameIgnoreCase(String name, String institutionName);

    boolean existsByNameIgnoreCaseAndInstitutionNameIgnoreCaseAndIdNot(String name, String institutionName, Long id);

    List<UserGroup> findByInstitutionNameIgnoreCaseAndDepartmentNameIgnoreCaseOrderByIdDesc(
            String institutionName,
            String departmentName
    );

    List<UserGroup> findByInstitutionNameIgnoreCaseOrderByIdDesc(String institutionName);

    java.util.Optional<UserGroup> findByNameIgnoreCase(String name);

    List<UserGroup> findAllByOrderByNameAsc();

    List<UserGroup> findByInstitutionNameIgnoreCaseOrderByNameAsc(String institutionName);

    List<UserGroup> findByInstitutionNameIgnoreCaseAndDepartmentNameIgnoreCaseOrderByNameAsc(
            String institutionName,
            String departmentName
    );
}
